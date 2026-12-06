// One small query over a project's state (tables-and-figures amendment,
// 2026-09-28). The Tables and figures view, the assistant's query_project and
// propose_output tools and the MCP server all read the project through this,
// so a new table or figure is a query plus a layout (lib/output-spec.mjs), not
// new code.
//
// A query is plain data:
//   { from: 'studies', template: 'Evidence table v12', collection: 'Table 5',
//     select: ['Study', 'Study design', 'Deformity share'],
//     where: 'Deformity share!=; Year>=2010',            // or [{ col, op, value }]
//     groupBy: ['collection', 'Surgical intent'], aggregate: ['count', 'mean(Follow-up (mo))'],
//     sort: ['collection', '-count'], limit: 50, offset: 0 }
// and answers plain rows with column metadata:
//   { columns: [{ id, label, type }], rows: [[…], …], refs: [[paperId, …], …],
//     total, offset, next_offset, notes: [] }
//
// Columns are named by id or label, case and spacing ignored: built-in record
// fields (Study, Year, DOI, collection, …), extraction fields, and the columns
// of an imported table ("Follow-up (mo)" or t_x.follow_up_mo or follow_up_mo).
// An unknown name is refused with the nearest names, so a caller can correct
// itself. Pure over the state object; nothing is written.
import { lib_screen$studies as includedStudies, lib_screen$finalDecision as finalDecision } from "../boot.mjs";
import { lib_datasets$datasets as datasets, lib_datasets$queryDataset as queryDataset, lib_datasets$cellValue as datasetCell } from "../boot.mjs";
import { savedAnalyses, sourceById, isStale } from './dataset-analysis-core.mjs';
import { lib_cells$patientRowsRead as patientRows, lib_cells$patientReportRowsRead as patientReportRows, lib_cells$citationsOf as citationsOf, lib_cells$addressOf as addressOf, lib_cells$columnsOf as columnsOf, lib_cells$cellsOf as cellsOf, lib_cells$valueOf as valueOf, lib_cells$proofOf as proofOf, lib_cells$loadProofs as loadProofs, lib_cells$carryLoaded as carryLoaded, lib_cells$cellsByStudy as cellsByStudy, lib_cells$joinedArmsOf as joinedArmsOf, lib_cells$cellCountOf as cellCountOf } from "../boot.mjs";
import { lib_fields$fields as fields } from "../boot.mjs";
import { lib_arms$armsOf as armsOf } from "../boot.mjs";
import { lib_query_conditions$QueryError as QueryError, lib_query_conditions$fail as fail, lib_query_conditions$normName as norm, lib_query_conditions$isEmpty as isEmpty, lib_query_conditions$unquote as unquote, lib_query_conditions$toNumber as toNumber, lib_query_conditions$sameNumber as sameNumber, lib_query_conditions$splitTop as splitTop, lib_query_conditions$parseWhere as parseWhere, lib_query_conditions$matches as matches } from "../boot.mjs";
export { lib_query_conditions$QueryError as QueryError, lib_query_conditions$OPS as OPS, lib_query_conditions$normName as normName, lib_query_conditions$toNumber as toNumber, lib_query_conditions$sameNumber as sameNumber, lib_query_conditions$splitTop as splitTop, lib_query_conditions$parseWhere as parseWhere, lib_query_conditions$matches as matches } from "../boot.mjs";
import { reviewOf, runReview } from './reviews.mjs';
import { assessmentRows, itemColumns } from './appraisal-summary.mjs';
import { sameTableName } from './template-import.mjs';
import { gradeTable, registerPopulationCounter } from './sof.mjs';
import { synthesisTable, synthesisMembersAt, effectTable, outcomeRowTable } from './change-records.mjs';
import { changeKeysAt } from './change-row-keys.mjs';
import { changeRowMethod, changeRowsMethods } from './method-words.mjs';
import { keyOf, keyLabel } from './study-facets.mjs';
import { quantile } from './quantile.mjs';
import { clopperPearson } from './beta-exact.mjs';
import { searchYield } from './search-summary.mjs';
import { lib_patient_cases$casesOf as casesOf, lib_patient_cases$alsoReportedAs as alsoReportedAs } from "../boot.mjs";

export const SOURCES = {
  studies: 'Included studies (all records before screening), one row per study',
  records: 'Every library record, one row per record',
  arms: 'One row per study arm; a study without arms is one row. Arm values where recorded, else the study value',
  values: 'One row per extracted value, with its provenance (origin, verification, evidence)',
  screening: 'One row per record: title/abstract and full-text decisions with reasons',
  collections: 'One row per collection: name, parent, member count',
  searches: 'One row per logged search: source, query, date, records retrieved, review',
  search_yield: 'One row per database, register and other method the PRISMA flow counts (level source), then each arm of the flow and all sources (level arm, all): records identified, in the library, found only there, screened, sent to full text, included reports, included studies found and found only there, recall, precision, number needed to read',
  appraisal: 'One row per study and appraisal domain: tool, domain, judgement',
  analysis: 'One row per pooled result of the saved analysis',
  criteria: 'One row per eligibility criterion',
  runs: 'One row per workflow run: workflow, status, trigger, time',
  assessments: 'One row per study and appraisal instrument, wide: an answer per item (Q1…), items met of those that apply, and the grade under the review\'s stated rule',
  patients: 'One row per patient of the patient data, with the study it came from and every patient column (strategy, follow-up, event, …); a patient reported in several papers (a confirmed case) is one row, its values chosen by the case\'s rule',
  patient_reports: 'One row per patient as one report describes them: the patient data before cases are joined, with the case each row belongs to',
  dataset: 'One of the project\'s own datasets (name it with `dataset`), one row per row of the table',
  link_issues: 'Saved links whose target is missing, ambiguous or points back to the same record.',
  dependencies: 'One row per dependency of the project: a decision counted in a PRISMA box, a column a table reads, a result a manuscript sentence links, a script that reads a file. From, to, their kinds, how it is known',
  certainty: 'One row per GRADE outcome: counts, each domain\'s judgement and reason, certainty, effect',
  analyses: 'One row per analysis kept from a dataset or the patient data: dataset, analysis, results sentence, method, n, kept date, whether its data changed since',
  syntheses: 'One row per pooled result of the review\'s change syntheses (Syntheses, Change): synthesis, analysis, level, structure, trials, outcomes, participants, estimate, CI, PI, df, p',
  effects: 'One row per effect a change synthesis pools: synthesis, study, outcome, group, estimate, CI, SE, weight',
  results: 'One row per result of an analysis run (lib/result-rows.mjs): `run` current (the analysis now, the default), registered or a run id; analysis, title, section, kind, set, group, term, measure, each statistic as a number, the printed texts, whether the data changed since the run',
  changes: 'One row per study, outcome and arm the change synthesis reads: instrument, baseline, end, change, SDs, n, pre-post r, SMCR, variance and standing (Primary, or why it is left out)',
};

// tally(Col): each value with its count, most frequent first ("Crossover 12; Parallel 5"), a value's qualifier in parentheses left out
export const AGGREGATES = ['count', 'count_distinct', 'sum', 'mean', 'median', 'min', 'max', 'sd', 'variance', 'se', 'q1', 'q3', 'iqr', 'missing', 'list', 'tally', 'pooled_sd'];
export const LIMIT = 500;
/** The query language in one paragraph, for tools that describe it to a model or a person. */
export const QUERY_SYNTAX = 'query: { from: studies|arms|records|values|screening|collections|searches|search_yield|appraisal|analysis|criteria|runs|patients|patient_reports|assessments|certainty|dataset|analyses|syntheses|results|effects|changes|dependencies|link_issues, dataset: a stable dataset ID or unique name (from: dataset), run: current|registered|a run id (from: results), template: table name or id, collection: name (members only), scope: all (studies: every record), select: [column], where: "Year>=2020; Study design~cohort; collection in Table 1|Table 2; Deformity share is not empty" (operators = != ~ !~ > < >= <= in, is empty, is not empty; = and in on Collection keep only those collections), groupBy: [column], groupingSets: [[], [column], { by: [column], as: "Grouped by", level: "for []", where: "Design = crossover" }] (the groups of each set in turn, of the rows its where keeps, a Grouped by and a Level column; sort orders within each set), aggregate: ["count", "count(Col)", "count_distinct(Record ID) as Studies", "sum|mean|median|min|max|sd|variance|se|q1|q3|iqr|missing(Col)", "list(Col)" or { fn: "list", col: "Col", sep: " | " } (values in the order of the rows, each once), any function of the rows that meet a condition as { fn, col, where: "Pre-post r source = trial", as }, arithmetic over the aggregates before it as { fn: "calc", expr: "{Trials} - {Trials with a derived r}",, as } (and exact_lo({x}, {n}) and exact_hi({x}, {n}), the exact Clopper–Pearson 95% interval of x of n in percent), any function as { fn, col, firstBy: ["Study"] } (of each study the first row with a value of col, in the order of the source sort keys), "tally(Col)", "pooled_sd(SD col, n col)" (the pooled within-group SD, sqrt(sum (n-1) SD^2 / sum (n-1)); group means not used)], total: true (a Total row), first: [column] (the first row of each key, in source order after the sort keys that name source columns), having: where syntax over the columns of the result, pivot: { on: column, values: [column] } (long to wide), at: a commit id, tag or YYYY-MM-DD (the project as its history held it then), compute: [{ as: "Listed", compose: "{Study}: {Outcome:clause, 70 chars}" }] (a text column made on each row before where, first and groupBy read it; clause = the text before its first ";", N chars = its first N characters, leading number = the number the text begins with; or by condition: { as, cases: [{ where: "Decision = exclude", compose: "Excluded ({Reason:clause})" }], else: "Included" }), join: [{ query: { from: "studies", at: "2026-11-08" }, on: "Record ID" or ["Outer column", "Joined column"], kind: left|inner|anti, select: ["Year", { col, as }] }] (the columns of another query on each row by a key, before compute and where; its own at or now; one row per key; anti keeps the rows with no match), transpose: { label: "Feature", by: "Level", rows: ["Trials", "Designs"] } (each result row a column named by its Level, each other column a row), aggregate also { fn: "tally", col: "Instrument", distinct: "Study", levels: ["UPDRS-III"], ties: "code unit" } ("UPDRS-III 17 (13)"; levels first in their order, then most rows first) and { fn: "compose", as, compose: "{Median:max 1dp} ({Min:max 1dp} to {Max:max 1dp})" } or { fn: "compose", as, cases: [{ where: "Spread = 0", compose: "{Median} in every trial" }], else } over the aggregates before it (formats integer, 1dp-4dp, max 1dp-max 4dp), sort: ["Collection", "-Count", "Level by code unit" (capitals first, as a JavaScript sort orders text)], limit, offset }. Columns by label or id; a list column (Collection) puts a row in each of its values when grouped. Numbers are read strictly: "≥24", "60–96" or "2–3 days" are not numbers and are listed in notes.';



// ---- values ------------------------------------------------------------------
// Case, accents, and spaces, "_" and "-" between words are not significant in names.
/**
 * A dataset row's studies, where the dataset records them: a record id (column record, record_id or paper_id), a list of trials (trialList,
 * trial_list, study_list: labels split at commas and semicolons) or the one study a trial or study column names by its label. Only included
 * studies, a report counted as its trial; a label that fits none or two is left out. Nothing is read from a printed count. `row` -> ids or null.
 */
export function datasetStudyLookup(s) {
  const included = new Set(includedStudies(s).map(p => p.id)), byId = new Map(), byLabel = new Map();
  for (const p of s.papers || []) {
    const id = included.has(p.id) ? p.id : included.has(p.reportOf) ? p.reportOf : null;
    if (!id) continue;
    byId.set(p.id, id);
    const label = norm(p.label || '');
    if (label) (byLabel.get(label) || byLabel.set(label, new Set()).get(label)).add(id);
  }
  return { byId, byLabel };
}
/** A recorded ID and a unique study label have different evidential weight in the dependency graph. */
export function datasetRefOf(s, d, { lookup, withBasis = false } = {}) {
  const ids = (d?.columns || []).map(c => c.id), pick = re => ids.find(k => re.test(k));
  const recCol = pick(/^(record|record_id|paper_id)$/i), listCol = pick(/^(trial_?list|trials_list|study_?list|studies_list)$/i), oneCol = pick(/^(trial|study)$/i);
  if (!recCol && !listCol && !oneCol) return () => null;
  const { byId, byLabel } = lookup || datasetStudyLookup(s);
  const matchLabel = v => {
    const matches = byLabel.get(norm(String(v ?? '').replace(/[†‡*§¶]+/g, '').trim()));
    return matches?.size === 1 ? matches.values().next().value : null;
  };
  return row => {
    const refs = new Map();
    const rec = recCol && byId.get(String(row?.[recCol] ?? ''));
    if (rec) refs.set(rec, 'project');
    const label = v => { const id = matchLabel(v); if (id && !refs.has(id)) refs.set(id, 'label'); };
    if (listCol) for (const v of String(row?.[listCol] ?? '').split(/\s*[;,](?!\s*\d)\s*/)) label(v);
    if (oneCol && !refs.size) label(row?.[oneCol]);
    return refs.size ? (withBasis ? refs : [...refs.keys()]) : null;
  };
}
const squash = s => norm(s).replace(/[^a-z0-9]+/g, '');
function distance(a, b) {
  if (Math.abs(a.length - b.length) > 3) return 9;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const cur = [i]; for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[b.length];
}
const text = v => v == null ? '' : Array.isArray(v) ? v.join('; ') : String(v);
/** A number as a page of text shows it: a non-integer at 12 significant digits, so floating-point noise is not printed. */
export const shownNumber = v => (typeof v === 'number' && Number.isFinite(v) && !Number.isInteger(v) ? +v.toPrecision(12) : v);

const yearOf = p => { const m = String(p?.year ?? '').match(/\b(1[89]\d\d|20\d\d|21\d\d)\b/); return m ? Number(m[1]) : null; };
// a cell's text from valueOf's shape (lib/cells.mjs)
const cellText = v => v == null ? null : v.availability === 'not_found' && v.reported == null ? 'NR' : v.qualifier ? `${v.reported ?? ''} (${v.qualifier})` : String(v.reported ?? v.value ?? '');
// a cell's text as a query reads it, from valueOf's parts
const valueText = v => v == null ? null : v.availability === 'not_found' && v.reported == null ? 'NR' : v.qualifier ? `${v.reported ?? ''} (${v.qualifier})` : String(v.reported ?? v.value ?? '');
const authorName = a => typeof a === 'string' ? a : a?.name || [a?.given, a?.family].filter(Boolean).join(' ');

// ---- templates and columns ----------------------------------------------------------
/** The project's tables: the default extraction fields and every imported template. */
export function tablesOf(s) {
  // beside an imported study table the built-in fields are its "Other fields" (lib/templates.mjs), never a second "Study data"
  const imported = (s.templates || []).some(t => t?.source?.file && (t.columns || []).length);
  return [{ id: 'default', name: imported ? 'Other fields' : 'Study data', columns: fields(s) }, ...(s.templates || []).map(t => ({ ...t, columns: t.columns || [] }))];
}
/** The table a query reads: named by id or name; else the imported table holding the most values, else the default. */
export function tableFor(s, ref) {
  const all = tablesOf(s);
  if (ref != null && ref !== '') {
    const r = norm(ref), hit = all.find(t => t.id === ref) || all.find(t => norm(t.name) === r) || all.find(t => sameTableName(t.name, ref)) || (r === norm('Extraction') ? all[0] : null) || all.find(t => norm(t.name).includes(r));   // the default table was called Extraction
    if (!hit) fail(`Unknown template "${ref}". Templates: ${all.map(t => `${t.name} (${t.id})`).join(', ')}`);
    return hit;
  }
  const counts = new Map();
  for (const { column: f } of cellsOf(s)) { const dot = f.indexOf('.'); const id = dot > 0 ? f.slice(0, dot) : 'default'; counts.set(id, (counts.get(id) || 0) + 1); }
  const best = all.filter(t => t.id !== 'default').sort((a, b) => (counts.get(b.id) || 0) - (counts.get(a.id) || 0))[0];
  return best && (counts.get(best.id) || 0) > 0 ? best : all[0];
}

/** Collections as name lists per record, parents included (a record in "Table 1/Arm" is also in "Table 1"). */
function collectionIndex(s) {
  const all = s.collections || [], byId = new Map(all.map(c => [c.id, c])), out = new Map();
  for (const c of all) for (const m of c.members || []) {
    const names = out.get(m) || [];
    for (let x = c, guard = 0; x && guard < 20; x = byId.get(x.parent), guard++) if (!names.includes(x.name)) names.push(x.name);
    out.set(m, names);
  }
  const order = new Map(all.map((c, i) => [c.name, i]));
  for (const [k, v] of out) out.set(k, v.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }) || order.get(a) - order.get(b)));
  return out;
}

// A column: { id, label, type, get(row) }. Record columns read row.p; table
// columns read the value store (by arm on the arms source).
const robOverallOf = (s, id) => {
  const a = s.assessments?.[id], own = s.appraisalByStudy?.[id] || s.appraisalTool || 'rob2';
  return (a?.[own]?.overall) || Object.values(a || {}).find(v => v && typeof v === 'object' && v.overall)?.overall || '';
};
function recordColumns(s) {
  const colls = collectionIndex(s);
  const dec = (stage, p) => (stage === 'ft' ? s.fulltext : s.screening)?.[p.id]?.decision || '';
  return [
    { id: 'id', label: 'Record ID', type: 'text', get: r => r.p.id },
    { id: 'label', label: 'Study label', type: 'text', get: r => r.p.label || r.p.title || r.p.id, aliases: ['study', 'record'] },
    { id: 'title', label: 'Title', type: 'text', get: r => r.p.title || '' },
    { id: 'year', label: 'Year', type: 'number', get: r => yearOf(r.p) },
    { id: 'authors', label: 'Authors', type: 'text', get: r => (r.p.authors || []).slice(0, 3).map(authorName).join('; ') + ((r.p.authors || []).length > 3 ? '; et al.' : '') },
    { id: 'first_author', label: 'First author', type: 'text', get: r => { const a = authorName((r.p.authors || [])[0] || ''); return a.includes(',') ? a.split(',')[0].trim() : a.split(/\s+/).at(-1) || ''; } },
    { id: 'journal', label: 'Journal', type: 'text', get: r => r.p.journal || '' },
    { id: 'doi', label: 'DOI', type: 'text', get: r => r.p.doi || '' },
    { id: 'pmid', label: 'PMID', type: 'text', get: r => r.p.pmid || '' },
    { id: 'number', label: 'Study number', type: 'number', get: r => Number(r.p.folderNo) || null, aliases: ['no'] },
    { id: 'pdf', label: 'PDF', type: 'text', get: r => r.p.pdf ? 'attached' : 'missing' },
    { id: 'ta_decision', label: 'Title/abstract decision', type: 'text', get: r => dec('ta', r.p), aliases: ['ta'] },
    { id: 'ft_decision', label: 'Full-text decision', type: 'text', get: r => dec('ft', r.p), aliases: ['ft'] },
    { id: 'decision', label: 'Decision', type: 'text', get: r => finalDecision(s, r.p.id)?.decision || '' },
    { id: 'collection', label: 'Collection', type: 'list', get: r => colls.get(r.p.id) || [], aliases: ['collections'] },
    // the study's overall risk-of-bias judgement as Appraisal records it (the instrument's overall), so a characteristics table carries it
    { id: 'rob_overall', label: 'Risk of bias (overall)', type: 'text', get: r => robOverallOf(s, r.p.id) },
  ];
}

/** The value of a table column for a row (valueOf's parts): the arm's own value, else the study value (split per arm when the import kept the arms). */
function cellValue(s, table, row, col) {
  const plain = valueOf(s, { study: row.p.id, column: col.id });
  if (row.arm == null) {
    // A study row of a study whose arms hold this column reads the arms, in order.
    const arms = plain || table?.id === 'default' ? null : armsOf(table, row.p.id);
    if (!arms?.length) return plain;
    const own = arms.map(a => valueOf(s, { study: row.p.id, column: col.id, arm: a.id })).filter(v => valueText(v) != null);
    if (!own.length) return plain;
    // every arm the same (a crossover's one outcome, its one design): the study's value is that value, once (2 Nov 2026: Table 1 of the
    // Sham response review read "Y-BOCS total; primary outcome; Y-BOCS total; primary outcome")
    const texts = own.map(v => valueText(v)), same = own.length === arms.length && texts.every(t => t === texts[0]);
    if (same) return own[0];
    const text = texts.join('; ');
    return { ...own[0], reported: text, value: own.length === 1 ? own[0].value : text };
  }
  if (row.arm.id) { const own = valueOf(s, { study: row.p.id, column: col.id, arm: row.arm.id }); if (own) return own; }
  const joined = plain && joinedArmsOf(s, { study: row.p.id, column: col.id });
  if (joined?.length > 1) {
    const t = joined[row.arm.index];
    return t == null || String(t).trim() === '' ? null : { ...plain, reported: String(t), value: String(t) };
  }
  return plain;
}
function tableColumns(s, table) {
  let inc = null; const included = () => (inc ||= includedStudies(s));
  return (table.columns || []).flatMap(c => {
    const short = table.id === 'default' ? c.id : c.id.slice(c.id.indexOf('.') + 1);
    const multi = c.multiple === true;   // a cell of several levels ("A; B"), read apart as a list
    const type = multi ? 'list' : c.type === 'number' || c.type === 'integer' ? 'number' : 'text';
    const label = c.label || c.name || c.id;
    const levels = r => { const t = valueText(cellValue(s, table, r, c)); return t == null ? [] : String(t).split(';').map(x => x.trim()).filter(Boolean); };
    const col = { id: c.id, label, type, table: table.id, short, aliases: [`${table.name}: ${label}`, `${table.name} · ${label}`],   // lint-allow-dot: reads labels saved before 2026-10-20
      get: multi ? r => { const l = levels(r); return l.length ? l : null; } : r => { const v = cellValue(s, table, r, c); const t = valueText(v); if (t == null) return null; return type === 'number' ? (toNumber(v.value) ?? toNumber(t) ?? t) : t; },
      raw: r => cellValue(s, table, r, c) };
    // the levels per cell: 1 is "only this"
    if (multi) return [col, { id: `${c.id}#n`, label: `${label} (levels)`, type: 'number', table: table.id, short: `${short}_levels`, aliases: [], get: r => levels(r).length || null }];
    // a text column's key is read when a query names it (or the columns are listed): reading every column's cells for each query would
    // cost each output's render about 10 ms on a review of a hundred studies
    if (type === 'text') { let d = null; col.derived = () => (d ||= proseKeys(s, table, c, label, short, included)); }
    return [col];
  });
}
/**
 * A text column's key read from its prose (plan §4.15j, "Keys read from prose"; lib/study-facets.mjs keyOf, over the included studies), as a
 * column beside it when it reads something the text does not say plainly: "Washout, weeks" (2 days, 2 weeks and "4 (4-week washout)" in
 * weeks), "Age, years" (30.6 from "30.6 (SD 11.3; range 14–66)"), "Design, level" ("Crossover" from "Crossover (…)"). The text column
 * stays as it is, so a saved query reads what it read.
 */
function proseKeyOf(s, table, c, label, studies) {
  const included = studies(), textOf = p => valueText(cellValue(s, table, { p, arm: null }, c));
  const cells = included.map(p => ({ id: p.id, text: textOf(p) })).filter(x => x.text != null && String(x.text).trim() !== '');
  const key = cells.length ? keyOf(label, cells, { total: included.length }) : null;
  // the key is a column only when it reads what the text does not say plainly
  const adds = key && (key.kind === 'number' ? cells.some(x => key.read(x.text) !== toNumber(x.text)) : cells.some(x => key.levels(x.text).join('; ') !== String(x.text).trim()));
  return adds ? { key, multi: key.kind === 'level' && cells.some(x => key.levels(x.text).length > 1) } : null;
}
function proseKeys(s, table, c, label, short, included) {
  const k = proseKeyOf(s, table, c, label, included);
  if (!k) return [];
  const { key, multi } = k, textOf = r => valueText(cellValue(s, table, r, c)), base = { table: table.id, aliases: [], label: keyLabel(label, key) };
  if (key.kind === 'number') return [{ ...base, id: `${c.id}#v`, type: 'number', short: `${short}_number`, get: r => { const t = textOf(r); return t == null ? null : key.read(t); } }];
  return [{ ...base, id: `${c.id}#l`, type: multi ? 'list' : 'text', short: `${short}_level`,
    get: r => { const t = textOf(r), l = t == null ? [] : key.levels(t); return !l.length ? null : multi ? l : l[0]; } }];
}
const armColumns = () => [
  { id: 'arm', label: 'Arm', type: 'number', get: r => r.arm ? r.arm.index + 1 : 1 },
  { id: 'arm_label', label: 'Arm label', type: 'text', get: r => r.arm?.label || '' },
];

function simpleColumns(defs) { return defs.map(([id, label, type, get, aliases]) => ({ id, label, type, get, aliases })); }

// ---- sources -----------------------------------------------------------------
function armsFor(s, table, p) {
  const split = table?.id !== 'default' ? armsOf(table, p.id) : null;
  if (split) return split.map((a, i) => ({ id: a.id, label: a.label, index: i }));
  // Joined imports keep each arm's text on the study value (`arms`).
  let n = 1, labels = null;
  for (const c of table?.columns || []) {
    const arms = joinedArmsOf(s, { study: p.id, column: c.id });
    if (arms && arms.length > n) { n = arms.length; if (/^arm\b/i.test(c.label || '')) labels = arms; }
    if (arms && /^arm\b/i.test(c.label || '') && arms.length > 1) labels = arms;
  }
  if (n < 2) return [null];
  return Array.from({ length: n }, (_, i) => ({ id: null, label: String(labels?.[i] ?? `Arm ${i + 1}`).split('\n')[0].trim(), index: i }));
}

const lazySources = new Map();
/** A source that lives in its own module, loaded on first use (lib/deps-source.mjs registers `dependencies`): `make(s, q, { simpleColumns })` answers { rows, cols, refOf }. */
export const registerSource = (name, make) => { lazySources.set(name, make); };
const dependencySource = () => import('./deps-source.mjs');
const LAZY = { dependencies: dependencySource, link_issues: dependencySource, results: () => import('./results-source.mjs') };

/**
 * A source's shape as stored now: { rows, columns, cells, filled } where filled counts the cells that hold a value (an empty list is empty).
 * Lib/database-tables.mjs lists the project's tables with it. Throws as `source` does (an unknown or loading source).
 */
export function sourceShape(s, from, extra = {}) {
  const src = source(s, normalizeQuery({ ...extra, from }));
  let filled = 0;
  for (const r of src.rows) for (const c of src.cols) {
    const v = c.get(r);
    if (Array.isArray(v) ? v.length : v != null && String(v).trim() !== '') filled++;
  }
  return { rows: src.rows.length, columns: src.cols.length, cells: src.rows.length * src.cols.length, filled };
}

/** The columns a query's source offers (id, label, type), as an editor lists them before the query runs; the source as it is now (`at` is not read). */
export function queryColumns(s, query) {
  const q = normalizeQuery(query), src = source(s, q);
  // a join's query may not be readable yet (its `at`): its columns are then the ones its select names, as text
  let joined;
  try { joined = withJoins(src, q.join, s, 0, []); } catch (e) {
    if (!(e instanceof QueryError) || !q.join) throw e;
    joined = { ...src, cols: [...src.cols, ...q.join.flatMap((j, i) => listOf(j?.select).map((x, k) => ({ id: `joined_${i + 1}_s${k + 1}`, label: String((x && typeof x === 'object' ? x.as || x.label || x.col || x.column : x) ?? ''), type: 'text' })))] };
  }
  return withComputed(joined, q.compute).cols.map(({ id, label, type }) => ({ id, label, type }));
}

function source(s, q) {
  const from = q.from || 'studies';
  if (LAZY[from] && !lazySources.has(from)) { LAZY[from]().catch(() => {}); fail(`The ${from} source is loading: ask again in a moment`); }
  if (q.run != null && from !== 'results') fail(`run names an analysis run of the results source, not of ${from}`);
  if (lazySources.has(from)) return lazySources.get(from)(s, q, { simpleColumns });
  if (!SOURCES[from]) fail(`Unknown source "${from}". Sources: ${Object.keys(SOURCES).join(', ')}`);
  const inCollection = q.collection != null && q.collection !== '' ? collectionMembers(s, q.collection) : null;
  const keep = p => !inCollection || inCollection.has(p.id);
  if (from === 'studies' || from === 'records' || from === 'arms') {
    const table = tableFor(s, q.template);
    const scope = from === 'records' || q.scope === 'all' ? (s.papers || []) : includedStudies(s);
    const papers = scope.filter(keep);
    const rows = from === 'arms' ? papers.flatMap(p => armsFor(s, table, p).map(arm => ({ p, arm }))) : papers.map(p => ({ p, arm: null }));
    const extra = [...tablesOf(s).filter(t => t.id !== table.id && t.id !== 'default')];
    const cols = [...recordColumns(s), ...(from === 'arms' ? armColumns() : []), ...tableColumns(s, table),
      ...(table.id !== 'default' ? tableColumns(s, tablesOf(s)[0]) : []), ...extra.flatMap(t => tableColumns(s, t))];
    return { rows, cols, table, refOf: r => r.p.id };
  }
  const byId = new Map((s.papers || []).map(p => [p.id, p]));
  const label = id => byId.get(id)?.label || byId.get(id)?.title || id;
  if (from === 'values') {
    const tables = tablesOf(s), colOf = new Map(tables.flatMap(t => t.columns.map(c => [c.id, { c, t }])));
    // each cell by its reference (lib/cells.mjs): the column id keeps its ~outcome, as the Column ID column always showed it
    const rows = cellsOf(s).map(ref => {
      const cid = ref.outcome ? `${ref.column}~${ref.outcome}` : ref.column;
      return { ref, k: addressOf(ref), pid: ref.study, cid, arm: ref.arm || '', v: valueOf(s, ref), meta: colOf.get(cid) };
    }).filter(r => byId.has(r.pid) && keep(byId.get(r.pid)) && (q.template == null || q.template === '' || r.meta?.t.id === tableFor(s, q.template).id));
    // what each cell's proof cites, read from the summary (lib/cells.mjs citationsOf, no proofs loaded); made when the column is read
    let cites = null;
    const citesOf = k => {
      if (!cites) { cites = new Map(); for (const c of citationsOf(s)) if (!c.locator) { const a = addressOf(c.ref); (cites.get(a) || cites.set(a, []).get(a)).push(c); } }
      return cites.get(k) || [];
    };
    // a text quote with no page says 'text' (it said "p. undefined" before 5 Dec 2026)
    const citeText = c => c.kind === 'text' ? (c.page != null ? `p. ${c.page}` : 'text') : c.kind === 'file' ? `${String(c.path || '').split('/').pop()}${c.place?.sheet ? ` ${c.place.sheet}!${c.place.cell || ''}` : ''}` : c.kind;
    return { rows, refOf: r => r.pid, cols: simpleColumns([
      ['study', 'Study', 'text', r => label(r.pid), ['label']], ['id', 'Record ID', 'text', r => r.pid],
      ['template', 'Template', 'text', r => r.meta?.t.name || ''], ['column_id', 'Column ID', 'text', r => r.cid],
      ['column', 'Column', 'text', r => r.meta?.c.label || r.cid, ['field']], ['arm', 'Arm', 'text', r => r.arm],
      ['value', 'Value', 'text', r => cellText(r.v)], ['number', 'Number', 'number', r => toNumber(r.v?.value) ?? toNumber(r.v?.reported)],
      ['origin', 'Origin', 'text', r => r.v?.origin || ''], ['verification', 'Verification', 'text', r => r.v?.verification || ''],
      ['availability', 'Availability', 'text', r => r.v?.availability || ''],
      // the proof's columns (PROOF_COLUMNS): read through proofOf, so a query that asks for them loads its studies first (loadQueryProofs)
      ['extractor', 'Extractor', 'text', r => proofOf(s, r.ref)?.extractor || ''],
      ['evidence', 'Evidence', 'text', r => citesOf(r.k).map(citeText).join('; ')],
      ['source', 'Source', 'text', r => proofOf(s, r.ref)?.source || ''], ['at', 'Recorded', 'text', r => proofOf(s, r.ref)?.at || ''],
    ]) };
  }
  if (from === 'dataset') {
    const d = queryDataset(s, q.dataset);
    if (!d) {
      const choices = datasets(s);
      const matches = choices.filter(d => [d.name, ...(Array.isArray(d.aliases) ? d.aliases : [])].some(n => String(n).trim().toLowerCase() === String(q.dataset).trim().toLowerCase()));
      const shown = matches.length ? matches : choices;
      const sample = shown.slice(0, 8).map(d => `${d.name} (${d.id})`).join(', ');
      if (matches.length > 1) fail(`Dataset "${q.dataset}" matches multiple sources. Use a dataset ID: ${sample}`);
      if (q.dataset) fail(`No dataset "${q.dataset}". ${choices.length ? `Available sources include ${sample}` : 'This project has no datasets.'}`);
      fail('No datasets in the project');
    }
    const rows = d.rows.map((r, i) => ({ r, i }));
    const own = d.columns.map(c => ({ id: c.id, label: c.label, type: c.type === 'number' || c.type === 'integer' ? 'number' : 'text',
      get: r => c.type === 'number' || c.type === 'integer' ? datasetCell(r.r[c.id], c.type) : (r.r[c.id] === '' || r.r[c.id] == null ? null : String(r.r[c.id])) }));
    const refOf = datasetRefOf(s, d);
    return { rows, refOf: r => refOf(r.r), cols: [...own, ...simpleColumns([['row', 'Row', 'number', r => r.i + 1]]).filter(c => !own.some(o => o.id === c.id))] };
  }
  if (from === 'analyses') {
    // Analyses kept from the Datasets view's Analyse page (lib/dataset-analysis.mjs).
    const rows = savedAnalyses(s).map(a => ({ a, d: sourceById(a.datasetId, s) }));
    return { rows, refOf: () => null, cols: simpleColumns([['dataset', 'Dataset', 'text', r => r.d?.name || ''], ['analysis', 'Analysis', 'text', r => r.a.result?.title || r.a.kind],
      ['sentence', 'Result', 'text', r => r.a.result?.sentence || ''], ['method', 'Method', 'text', r => r.a.method || r.a.result?.method || ''],
      ['n', 'n', 'number', r => r.a.result?.n?.used ?? null], ['kept', 'Kept', 'text', r => r.a.at || ''], ['stale', 'Data changed since', 'text', r => isStale(r.a, s) ? 'yes' : 'no']]) };
  }
  if (from === 'patients' || from === 'patient_reports') {
    // Patient data: one row per patient, the study's own fields beside the patient's columns. `patients` reads the case rows (a patient
    // reported in several papers is one row, lib/patient-cases.mjs); `patient_reports` the rows as each report gives them. With no case
    // in the project both are the stored rows.
    const cases = casesOf(s), reports = from === 'patient_reports', counted = cases.filter(c => c.counted);
    const members = id => cases.find(c => c.id === String(id))?.members || null;
    const inScope = p => !inCollection || (members(p.id) || [p]).some(m => m.study_id && inCollection.has(m.study_id));
    const rows = (reports ? patientReportRows(s) : patientRows(s)).filter(inScope).map(p => ({ p, paper: byId.get(p.study_id) || null }));
    const own = columnsOf(s, 'patients').map(c => ({ id: c.id, label: c.name || c.id, type: c.type === 'number' || c.type === 'boolean' ? 'number' : 'text',
      get: r => { const v = r.p[c.id]; if (v == null || v === '') return null; return c.type === 'number' || c.type === 'boolean' ? toNumber(v) : String(v); }, aliases: c.id === 'label' ? ['patient'] : [] }));
    const fixed = simpleColumns([['study', 'Study', 'text', r => r.paper?.label || r.paper?.title || '', ['report', 'study label']], ['study_id', 'Record ID', 'text', r => r.p.study_id || ''],
      ['first_author', 'First author', 'text', r => { const a = authorName((r.paper?.authors || [])[0] || ''); return a.includes(',') ? a.split(',')[0].trim() : a.split(/\s+/).at(-1) || ''; }],
      ['doi', 'DOI', 'text', r => r.paper?.doi || ''], ['journal', 'Journal', 'text', r => r.paper?.journal || ''],
      ['source_row', 'Source row', 'number', r => r.p.src?.row ?? null]]);
    // a project with a case gets the columns that say so (none appear in a project without one, so its tables stay as they were)
    const caseCols = !cases.length ? [] : simpleColumns(reports
      ? [['case', 'Case', 'text', r => cases.find(c => c.members.some(m => String(m.id) === String(r.p.id)))?.id || ''],
        ['case_certainty', 'Case certainty', 'text', r => cases.find(c => c.members.some(m => String(m.id) === String(r.p.id)))?.certainty || '']]
      : counted.length ? [['reports', 'Reports', 'number', r => members(r.p.id)?.length || 1],
        ['also_reported_as', 'Also reported as', 'text', r => (members(r.p.id) ? alsoReportedAs(s, r.p, cases) : []).join('; ')]] : []);
    fixed.push(...caseCols);
    const taken = new Set(own.map(c => c.id));
    // keysOf: the patient a row is ("patient:<row id>", a confirmed case's id for its reports), so a table row opens that patient's values
    // and their quotes in Details (lib/row-sources.mjs patientSection), not the study's extracted values
    return { rows, refOf: r => r.p.study_id, keysOf: r => (r.p.id == null ? [] : [`patient:${r.p.id}`]), cols: [...own, ...fixed.filter(c => !taken.has(c.id))] };
  }
  if (from === 'screening') {
    const rows = (s.papers || []).filter(keep).map(p => ({ p, ta: s.screening?.[p.id] || {}, ft: s.fulltext?.[p.id] || {} }));
    return { rows, refOf: r => r.p.id, cols: [...recordColumns(s).filter(c => ['id', 'label', 'title', 'year', 'collection'].includes(c.id)), ...simpleColumns([
      ['ta_decision', 'Title/abstract decision', 'text', r => r.ta.decision || 'undecided', ['ta']], ['ta_reason', 'Title/abstract reason', 'text', r => r.ta.reason || ''],
      ['ta_by', 'Title/abstract reviewer', 'text', r => r.ta.by || ''], ['ft_decision', 'Full-text decision', 'text', r => r.ft.decision || (r.ta.decision === 'include' ? 'undecided' : ''), ['ft']],
      ['ft_reason', 'Full-text reason', 'text', r => r.ft.reason || ''], ['ft_by', 'Full-text reviewer', 'text', r => r.ft.by || ''],
      ['decision', 'Decision', 'text', r => (r.ft.decision || r.ta.decision || 'undecided')],
    ])] };
  }
  if (from === 'collections') {
    const all = s.collections || [], byC = new Map(all.map(c => [c.id, c]));
    return { rows: all.map(c => ({ c })), refOf: r => (r.c.members || []), cols: simpleColumns([
      ['name', 'Collection', 'text', r => r.c.name, ['collection']], ['parent', 'Parent', 'text', r => byC.get(r.c.parent)?.name || ''],
      ['members', 'Members', 'number', r => (r.c.members || []).length, ['count']], ['id', 'Collection ID', 'text', r => r.c.id],
    ]) };
  }
  if (from === 'searches') return { rows: (s.searches || []).map(x => ({ x })), refOf: () => null, cols: simpleColumns([
    ['source', 'Source', 'text', r => r.x.source || ''], ['kind', 'Kind', 'text', r => r.x.kind || ''], ['query', 'Query', 'text', r => r.x.query || ''],
    ['date', 'Date', 'text', r => String(r.x.date || r.x.at || '').slice(0, 10)], ['total', 'Records found', 'number', r => toNumber(r.x.total)],
    ['retrieved', 'Records retrieved', 'number', r => toNumber(r.x.retrieved ?? r.x.count)], ['status', 'Status', 'text', r => r.x.status || ''],
    // the review whose flow and search table the search belongs to (lib/reviews.mjs), so a table of searches can be one review's
    ['review', 'Review', 'text', r => reviewOf(s, runReview(s, r.x)).name],
  ]) };
  if (from === 'search_yield') {
    const y = searchYield(s), num = k => r => r.y[k] ?? null;
    return { rows: y.rows.map(r => ({ y: r })), refOf: () => null, cols: simpleColumns([
      ['source', 'Source', 'text', r => r.y.source], ['kind', 'Kind', 'text', r => r.y.kind], ['level', 'Level', 'text', r => r.y.level],
      ['identified', 'Records identified', 'number', num('identified')], ['runs', 'Runs', 'number', num('runs')],
      ['retrieved_by_runs', 'Retrieved by its runs', 'number', num('retrievedByRuns')], ['in_library', 'In the library', 'number', num('inLibrary')],
      ['only_here', 'Found only here', 'number', num('onlyHere')], ['screened', 'Screened', 'number', num('screened')],
      ['to_full_text', 'Sent to full text', 'number', num('toFullText')], ['included_reports', 'Included reports', 'number', num('includedReports')],
      ['studies_found', 'Included studies found', 'number', num('studiesFound')], ['studies_only_here', 'Studies found only here', 'number', num('studiesOnlyHere')],
      ['recall', 'Recall', 'number', num('recall')], ['precision', 'Precision', 'number', num('precision')], ['nnr', 'Number needed to read', 'number', num('nnr')],
    ]) };
  }
  if (from === 'appraisal') {
    const rows = [], inScope = q.scope === 'all' ? null : new Set(includedStudies(s).map(p => p.id));
    for (const [pid, a] of Object.entries(s.assessments || {})) {
      if (!byId.has(pid) || !keep(byId.get(pid)) || (inScope && !inScope.has(pid))) continue;
      const judged = j => typeof j === 'object' ? j?.judgement || j?.value || '' : j;
      // As the Appraisal view keeps them: one object of domain judgements per
      // instrument (assessments[paper][tool][domain]). A record from before
      // instruments holds its judgements flat, or as { tool, domains }.
      if (a.domains || a.judgements) {
        const tool = a.tool || 'rob2';
        for (const [d, j] of Object.entries(a.domains || a.judgements)) rows.push({ pid, tool, domain: d, judgement: judged(j) });
        if (a.overall) rows.push({ pid, tool, domain: 'overall', judgement: judged(a.overall) });
        continue;
      }
      for (const [k, v] of Object.entries(a || {})) {
        if (k === 'tool') continue;
        if (v && typeof v === 'object' && !('judgement' in v) && !('value' in v)) { for (const [d, j] of Object.entries(v)) rows.push({ pid, tool: k, domain: d, judgement: judged(j) }); }
        else rows.push({ pid, tool: a.tool || 'rob2', domain: k, judgement: judged(v) });
      }
    }
    return { rows, refOf: r => r.pid, cols: simpleColumns([['study', 'Study', 'text', r => label(r.pid)], ['id', 'Record ID', 'text', r => r.pid],
      ['tool', 'Tool', 'text', r => r.tool], ['domain', 'Domain', 'text', r => r.domain], ['judgement', 'Judgment', 'text', r => String(r.judgement || '')]]) };
  }
  if (from === 'assessments') {
    // the included studies' assessments (scope all: every record's), as the studies source: a trial's further report or an excluded record
    // keeps its answers but is not a row (2 Nov 2026: the Sham response folder's table had 119 rows for 114 trials)
    const inScope = q.scope === 'all' ? null : new Set(includedStudies(s).map(p => p.id));
    const rows = assessmentRows(s).filter(r => (!inCollection || inCollection.has(r.paperId)) && (!inScope || inScope.has(r.paperId)));
    const items = itemColumns(rows).map(c => ({ id: c.id.toLowerCase(), label: c.short, type: 'text', get: r => r.byShort[c.short] || null }));
    const cols = simpleColumns([['study', 'Study', 'text', r => r.study, ['label']], ['id', 'Record ID', 'text', r => r.paperId], ['tool', 'Tool', 'text', r => r.toolName], ['design', 'Design', 'text', r => r.design]]);
    const tail = simpleColumns([['met', 'Items met', 'number', r => r.met], ['applicable', 'Items applicable', 'number', r => r.applicable], ['pct', 'Proportion met (%)', 'number', r => r.pct == null ? null : Math.round(r.pct * 10) / 10],
      ['overall', 'Overall', 'text', r => r.overall || null], 
      // the instrument's own algorithm with no step up (lib/rob-overall.mjs severestOf), beside a project rule's Overall
      ['severest', 'Most severe domain', 'text', r => r.severest || null], ['grade', 'Risk of bias', 'text', r => r.grade || null, ['grade', 'risk of bias']]]);
    return { rows, refOf: r => r.paperId, cols: [...cols, ...items, ...tail] };
  }
  // the Certainty page's rows as its GRADE table reads them (lib/sof.mjs gradeTable): a Summary of findings output is a spec over this
  if (from === 'certainty') {
    const g = gradeTable(s), rows = g.rows, dom = id => r => r.domains.find(d => d.id === id);
    return { rows, refOf: () => null, notes: g.problems, cols: simpleColumns([
      ['outcome', 'Outcome', 'text', r => r.outcome], ['studies', 'Studies (participants)', 'text', r => r.studies], ['design', 'Study design', 'text', r => r.design],
      ...[['rob', 'Risk of bias'], ['inconsistency', 'Inconsistency'], ['indirectness', 'Indirectness'], ['imprecision', 'Imprecision'], ['publication', 'Publication bias']].flatMap(([id, l]) => [
        [id, l, 'text', r => dom(id)(r)?.judgement || ''], [`${id}_why`, `${l} reason`, 'text', r => dom(id)(r)?.explanation || '']]),
      ['upgrading', 'Upgrading factors', 'text', r => r.upgrading.judgement], ['certainty', 'Certainty', 'text', r => r.certainty.level],
      ['symbols', 'Certainty symbols', 'text', r => r.certainty.symbols], ['summary', 'Summary of findings', 'text', r => r.summary],
    ]) };
  }
  // the change syntheses (lib/change-records.mjs), computed from the record each time: Table 2 and the sensitivity table are specs over them
  if (from === 'syntheses' || from === 'effects') {
    const t = from === 'syntheses' ? synthesisTable(s) : effectTable(s);
    // a pooled row's studies (lib/change-tables.mjs `members`, beside the rows): the trials of its pool as the run registered them
    const membersAt = from === 'syntheses' ? synthesisMembersAt(s, t) : i => t.members?.[i];
    const members = new Map(t.rows.map((r, i) => [r, membersAt(i)]));
    // keysOf: the cells the row itself read (its pool's, row 84 (b)); null where the facts name none, so the press falls back to its trials'
    // methods: each row's method in words (lib/method-words.mjs), a column of its own, and the distinct methods of the rows a query keeps
    const at = new Map(t.rows.map((r, i) => [r, i])), keysAt = changeKeysAt(s, t), plan = s.synthesis?.change || null;
    return { rows: t.rows, refOf: r => r.paper_id || members.get(r) || null, keysOf: r => keysAt(at.get(r)), methods: rows => changeRowsMethods(rows, plan),
      cols: simpleColumns([...t.columns.map(([id, l, type, alias]) => [id, l, type, r => r[id] ?? null, alias]), ['method', 'Method', 'text', r => changeRowMethod(r, plan).line]]) };
  }
  // the per-outcome rows the change synthesis reads, each with its SMCR and standing (task 8694 of the Sham review)
  if (from === 'changes') {
    const t = outcomeRowTable(s);
    // keysOf: the cells each row read (lib/change-rows.mjs source_keys), so a result row names the values behind it (lib/row-sources.mjs)
    return { rows: t.rows, refOf: r => r.paper_id || null, keysOf: r => r.source_keys || [], cols: simpleColumns(t.columns.map(([id, l, type, alias, get]) => [id, l, type, get || (r => r[id] ?? null), alias || undefined])) };
  }
  if (from === 'analysis') {
    const a = s.analysis, list = a ? [a, ...(Array.isArray(a.outcomes) ? a.outcomes : [])] : [];
    const rows = list.flatMap(x => { const r = x?.result || x?.results || x; return r && (r.estimate != null || r.est != null || r.b != null) ? [{ x, r }] : []; });
    return { rows, refOf: () => null, cols: simpleColumns([
      ['outcome', 'Outcome', 'text', r => r.x.outcome || r.x.name || 'Primary outcome'], ['measure', 'Measure', 'text', r => r.x.measure || ''],
      ['estimate', 'Estimate', 'number', r => toNumber(r.r.estimate ?? r.r.est ?? r.r.b)], ['lo', 'Lower 95% CI', 'number', r => toNumber(r.r.lo ?? r.r.ci_lb)],
      ['hi', 'Upper 95% CI', 'number', r => toNumber(r.r.hi ?? r.r.ci_ub)], ['k', 'Studies', 'number', r => toNumber(r.r.k)], ['i2', 'I²', 'number', r => toNumber(r.r.I2 ?? r.r.i2)],
      ['model', 'Model', 'text', r => r.x.model || r.x.method || ''],
    ]) };
  }
  if (from === 'criteria') return { rows: (s.protocol?.criteria || []).map(c => ({ c })), refOf: () => null, cols: simpleColumns([
    ['id', 'Criterion ID', 'text', r => r.c.id || ''], ['kind', 'Kind', 'text', r => r.c.kind || ''], ['stage', 'Stage', 'text', r => r.c.stage || ''],
    ['text', 'Criterion', 'text', r => r.c.text || '', ['criterion']], ['question', 'Tested statement', 'text', r => r.c.question || ''],
  ]) };
  // runs
  const flows = new Map((s.workflows || []).map(f => [f.id, f]));
  return { rows: (s.workflowRuns || []).map(r => ({ r })), refOf: () => null, cols: simpleColumns([
    ['workflow', 'Workflow', 'text', x => flows.get(x.r.flowId)?.name || x.r.name || ''], ['number', 'Run', 'number', x => x.r.number || null],
    ['status', 'Status', 'text', x => x.r.status || ''], ['trigger', 'Trigger', 'text', x => x.r.trigger || 'manual'],
    ['at', 'Started', 'text', x => x.r.at || ''], ['error', 'Error', 'text', x => String(x.r.error || '').slice(0, 200)],
  ]) };
}

/** Members of a collection named by id or name, its descendants included. */
export function collectionMembers(s, ref) {
  const all = s.collections || [], r = norm(ref);
  const c = all.find(x => x.id === ref) || all.find(x => norm(x.name) === r);
  if (!c) fail(`Unknown collection "${ref}". Collections: ${all.map(x => x.name).join(', ') || 'none'}`);
  const ids = new Set(), walk = id => { const x = all.find(y => y.id === id); if (!x) return; (x.members || []).forEach(m => ids.add(m)); all.filter(y => y.parent === id).forEach(y => walk(y.id)); };
  walk(c.id);
  return ids;
}

// ---- column references ------------------------------------------------------------
// Names resolve in tiers, first match wins: an exact id; a label of the table
// the query reads ("Study" is that table's Study column); a record column
// ("Year", "Study label", "collection"); the table's short ids
// ("follow_up_mo"); then other tables and aliases ("study" for the record label).
function resolver(cols, mainTable = null) {
  const byKey = new Map();
  const add = (k, c) => { const n = norm(k); if (n && !byKey.has(n)) byKey.set(n, c); };
  const exact = new Map(cols.map(c => [c.id, c]));
  const main = cols.filter(c => c.table && c.table === mainTable), record = cols.filter(c => !c.table), rest = cols.filter(c => c.table && c.table !== mainTable);
  for (const c of main) add(c.label, c);
  for (const c of record) { add(c.id, c); add(c.label, c); }
  for (const c of main) add(c.short, c);
  for (const c of rest) { add(c.label, c); add(c.short, c); }
  for (const c of cols) for (const a of c.aliases || []) add(a, c);
  // a key read from a column's prose ("Washout, weeks", "Design, level", washout_number, t.design#l): built when named
  const derivedCol = ref => {
    const m = /^(.*?)(?:,\s*(?:level|number|days|weeks|months|years)|_number|_level|#[vl])$/i.exec(String(ref).trim());
    const base = m && (exact.get(m[1]) || byKey.get(norm(m[1])));
    if (!base?.derived) return null;
    const n = norm(ref);
    return base.derived().find(x => x.id === String(ref).trim() || norm(x.label) === n || norm(x.short) === n) || null;
  };
  return ref => {
    if (exact.has(String(ref))) return exact.get(String(ref));
    const c = byKey.get(norm(ref));
    if (c) return c;
    const d = derivedCol(ref);
    if (d) return d;
    const q = squash(ref), near = [...new Set(cols.filter(x => { const l = squash(x.label); return q && l && (l.includes(q) || q.includes(l) || distance(l, q) <= 2); }).map(x => x.label))].slice(0, 5);
    const names = [...new Set(cols.map(x => x.label))];
    fail(`Unknown column "${ref}".${near.length ? ` Did you mean: ${near.map(x => `"${x}"`).join(', ')}?` : ''} Columns: ${names.slice(0, 40).join(', ')}${names.length > 40 ? ', …' : ''}`);
  };
}

// ---- aggregates ---------------------------------------------------------------------
/** "count", "mean(Follow-up (mo))", { fn: 'max', col: 'Year', as: 'Latest' }; a list may name its separator: { fn: 'list', col, sep: ' | ' }. */
export function parseAggregate(a) {
  if (a && typeof a === 'object') {
    const unknown = Object.keys(a).filter(k => !AGG_KEYS.has(k));
    if (unknown.length) fail(`Unknown aggregate key${unknown.length > 1 ? 's' : ''} ${unknown.map(k => `"${k}"`).join(', ')}. Keys: fn, col, as, sep, firstBy, where, expr`);
    const fn = String(a.fn || a.op || '').toLowerCase();
    if (fn === 'calc') {
      if (typeof a.expr !== 'string' || !a.expr.trim()) fail('calc: expr is arithmetic over earlier aggregates by their labels, e.g. { fn: "calc", expr: "{Trials} - {Trials with a derived r}", as: "Trials with r assumed" }');
      if (!a.as && !a.label) fail(`calc "${a.expr}": name its column with as`);
      for (const k of ['col', 'column', 'sep', 'firstBy', 'first_by', 'where']) if (a[k] != null) fail(`calc takes expr and as; ${k} belongs to the aggregates it reads`);
      return { fn, expr: a.expr, as: a.as || a.label, ...calcParse(a.expr) };
    }
    if (fn === 'compose') {
      // compose: text over the aggregates written before it, by their labels: "{Median weeks:max 1dp} ({Min weeks:max 1dp} to {Max weeks:max 1dp})",
      // or by cases whose wheres read those aggregates ("Spread = 0"); docs/Datasets_as_queries_2026-11.md, batch 10
      const cases = a.cases !== undefined;
      if (!(a.as || a.label)) fail('compose: name its column with as');
      if (cases ? !Array.isArray(a.cases) || !a.cases.length || a.compose != null : typeof a.compose !== 'string') fail(`compose "${a.as || a.label}": compose is text with {aggregate} or {aggregate:format} parts, or cases: [{ where, compose }] with else`);
      for (const k of ['col', 'column', 'sep', 'firstBy', 'first_by', 'where', 'expr', 'distinct']) if (a[k] != null) fail(`compose takes compose (or cases and else) and as; ${k} belongs to the aggregates it reads`);
      if (!cases && a.else != null) fail(`compose "${a.as || a.label}": else goes with cases`);
      const ways = cases ? a.cases.map((k, j) => { if (!k || typeof k !== 'object' || Array.isArray(k) || typeof k.compose !== 'string' || k.where == null || k.where === '' || Object.keys(k).some(x => x !== 'where' && x !== 'compose')) fail(`compose "${a.as || a.label}": case ${j + 1} is { where: "Aggregate = value", compose: "text or {aggregate}" }`);
        return { where: parseWhere(k.where), parts: aggParts(k.compose) }; }) : [{ where: [], parts: aggParts(a.compose) }];
      if (a.else != null && typeof a.else !== 'string') fail(`compose "${a.as || a.label}": else is text or {aggregate}`);
      return { fn, as: a.as || a.label, ways, other: cases && a.else != null ? aggParts(a.else) : cases ? [] : null };
    }
    if (!AGGREGATES.includes(fn)) fail(`Unknown aggregate "${a.fn}". Aggregates: ${AGGREGATES.join(', ')}, calc, compose`);
    if (a.compose != null || a.cases != null || a.else != null) fail(`compose, cases and else belong to { fn: "compose" }; ${fn} takes none`);
    if ((a.levels != null || a.ties != null) && fn !== 'tally') fail(`levels and ties order tally's values; ${fn} takes none`);
    if (a.levels != null && (!Array.isArray(a.levels) || !a.levels.length || a.levels.some(x => typeof x !== 'string' || !x.trim()))) fail('levels: the values tally writes first, in this order (["Parallel group", "Delayed activation", "Crossover"]); the others follow, most rows first');
    if (a.ties != null && a.ties !== 'code unit') fail('ties: "code unit" orders values with as many rows as a JavaScript sort orders text (capitals first); the default is alphabetical');
    if (a.distinct != null && (fn !== 'tally' || typeof a.distinct !== 'string' || !a.distinct.trim())) fail(`distinct: the column whose distinct values tally counts beside each value ("UPDRS-III 17 (13)": outcomes, trials), written as its name; ${fn} takes none`);
    if (a.distinct != null && !(a.as || a.label)) fail('tally with distinct: name its column with as (its label would be the same as the tally without it)');
    if (a.expr != null) fail(`expr belongs to calc; ${fn} takes none`);
    if (a.sep != null && (fn !== 'list' || typeof a.sep !== 'string' || !a.sep)) fail(`sep: a separator of list's values, written as text (" | "); ${fn} takes none`);
    const firstBy = listOf(a.firstBy ?? a.first_by);
    if (firstBy.length && !(a.col ?? a.column)) fail(`firstBy: ${fn} needs the column whose value it takes, e.g. { fn: "${fn}", col: "Change", firstBy: ["Study"] }`);
    const where = parseWhere(a.where);
    if (where.length && !(a.as || a.label)) fail(`${fn} with where: name its column with as (its label would be the same as the ${fn} over every row)`);
    return { fn, col: a.col ?? a.column ?? null, as: a.as || a.label || null, ...(a.sep != null ? { sep: a.sep } : {}), ...(a.distinct != null ? { distinct: a.distinct.trim() } : {}), ...(a.levels != null ? { levels: a.levels } : {}), ...(a.ties != null ? { ties: a.ties } : {}), ...(firstBy.length ? { firstBy } : {}), ...(where.length ? { where } : {}) };
  }
  const t = String(a || '').trim(), m = /^([a-z_][a-z_0-9]*)\s*(?:\((.*)\))?(?:\s+as\s+(.+))?$/i.exec(t);
  if (!m || !AGGREGATES.includes(m[1].toLowerCase())) fail(`Cannot read the aggregate "${t}". Write count, count(Column), count_distinct(Study), or a function of a column. Available functions: ${AGGREGATES.join(', ')}.`);
  return { fn: m[1].toLowerCase(), col: m[2]?.trim() || null, as: m[3]?.trim() || null };
}
const AGG_KEYS = new Set(['fn', 'op', 'col', 'column', 'as', 'label', 'sep', 'firstBy', 'first_by', 'where', 'expr', 'distinct', 'compose', 'cases', 'else', 'levels', 'ties']);
// calc (24 Nov 2026, Sham #21): + - * / and parentheses over numbers and {labels} of the aggregates written before it in the same
// query, each group's own values: "{Trials} - {Trials with a derived r}". A part that is empty, or a division by zero, leaves the cell empty
function calcParse(expr) {
  const toks = [], refs = [];
  for (let i = 0; i < expr.length;) {
    const ch = expr[i];
    if (/\s/.test(ch)) { i++; continue; }
    if ('+-*/(),'.includes(ch)) { toks.push(ch); i++; continue; }
    // exact_lo(x, n) and exact_hi(x, n): the exact (Clopper–Pearson) 95% interval of x of n, in percent (work queue row 90 (a): "12/13 (92.3) [64.0–99.8]")
    const f = /^(exact_lo|exact_hi)\s*\(/.exec(expr.slice(i)); if (f) { toks.push({ fn: f[1] }); i += f[0].length; continue; }
    if (ch === '{') { const end = expr.indexOf('}', i); if (end < 0) fail(`calc "${expr}": a "{" with no "}"`); const name = expr.slice(i + 1, end).trim(); if (!name) fail(`calc "${expr}": "{}" names no aggregate`); toks.push({ ref: refs.length }); refs.push(name); i = end + 1; continue; }
    const m = /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i.exec(expr.slice(i)); if (!m) fail(`calc "${expr}": cannot read "${expr.slice(i, i + 12)}"; write numbers, {aggregate labels}, + - * / and ( ), exact_lo(x, n), exact_hi(x, n)`);
    toks.push({ num: Number(m[0]) }); i += m[0].length;
  }
  // recursive descent; checked once here, evaluated per group
  let p = 0;
  const expect = () => fail(`calc "${expr}": an operand is missing`);
  const atom = () => { const t = toks[p++]; if (t === '(') { const e = sum(); if (toks[p++] !== ')') fail(`calc "${expr}": a "(" with no ")"`); return e; } if (t === '-') { const e = atom(); return v => { const x = e(v); return x == null ? null : -x; }; } if (t && typeof t === 'object' && t.fn) { const x = sum(); if (toks[p++] !== ',') fail(`calc "${expr}": ${t.fn}(x, n) takes two operands`); const n = sum(); if (toks[p++] !== ')') fail(`calc "${expr}": ${t.fn}( with no ")"`);
    const k = t.fn === 'exact_lo' ? 0 : 1; return v => { const a = x(v), b = n(v); return a == null || b == null || !(b > 0) || a < 0 || a > b || !Number.isInteger(a) || !Number.isInteger(b) ? null : 100 * clopperPearson(a, b)[k]; }; }
    if (t && typeof t === 'object') return t.num != null ? () => t.num : v => v[t.ref]; return expect(); };
  const prod = () => { let e = atom(); while (toks[p] === '*' || toks[p] === '/') { const op = toks[p++], l = e, r = atom(); e = v => { const x = l(v), y = r(v); return x == null || y == null ? null : op === '*' ? x * y : y === 0 ? null : x / y; }; } return e; };
  const sum = () => { let e = prod(); while (toks[p] === '+' || toks[p] === '-') { const op = toks[p++], l = e, r = prod(); e = v => { const x = l(v), y = r(v); return x == null || y == null ? null : op === '+' ? x + y : x - y; }; } return e; };
  const run = sum(); if (p < toks.length) fail(`calc "${expr}": cannot read it past "${typeof toks[p] === 'string' ? toks[p] : '…'}"`);
  return { refs, run };
}
// 23 Nov 2026 (Sham #11): an aggregate keeps the value it computes, and the cell's format rounds it, once. Rounding here to 6 decimals first
// printed the median of 1.3 and 1.6 (1.4500000000000002) as 1.4 at 1dp where the script that made the copy, rounding once, printed 1.5
// a result column's label for a function of a column ("SD Change", "Lower quartile Change"), else the function's name capitalized
// compose's parts: {aggregate} or {aggregate:format}, text between; formats integer, 1dp to 4dp (fixed decimals) and "max 1dp" to "max 4dp"
// (at most that many: 13, 8.7, 104.3); a number without a format as shown elsewhere (12 significant digits)
const AGG_FORMAT = /^(?:integer|[1-4]dp|max [1-4]dp)$/;
function aggParts(t) {
  const parts = []; let lit = '';
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if ((ch === '{' || ch === '}') && t[i + 1] === ch) { lit += ch; i++; continue; }
    if (ch === '}') fail(`compose "${t}": a "}" with no "{" (write "}}" for a brace)`);
    if (ch !== '{') { lit += ch; continue; }
    const end = t.indexOf('}', i); if (end < 0) fail(`compose "${t}": a "{" with no "}" (write "{{" for a brace)`);
    const inner = t.slice(i + 1, end), colon = inner.lastIndexOf(':'), fmt = colon > 0 ? inner.slice(colon + 1).trim() : '';   // lint-cells: not a cell key (a part before its format)
    const known = AGG_FORMAT.test(fmt), ref = (known ? inner.slice(0, colon) : inner).trim();
    if (!ref) fail(`compose "${t}": an empty part {}`);
    if (!known && /^(?:max\s*)?\d+\s*d\.?p\.?$|^integ/i.test(fmt)) fail(`compose "${t}": "${fmt}" is not a format; formats: integer, 1dp to 4dp, max 1dp to max 4dp`);
    if (lit) { parts.push({ text: lit }); lit = ''; }
    parts.push({ ref, fmt: known ? fmt : '' }); i = end;
  }
  if (lit) parts.push({ text: lit });
  return parts;
}
const aggText = (v, fmt) => {
  if (v == null || v === '' || typeof v !== 'number' || !Number.isFinite(v)) return text(v);
  if (fmt === 'integer') return String(Math.round(v));
  const m = /^(max )?([1-4])dp$/.exec(fmt);
  if (m) { const x = v.toFixed(Number(m[2])); return m[1] ? String(Number(x)) : x; }
  return String(shownNumber(v));
};
// tally with distinct: each value with its rows and, in parentheses, the distinct values of another column among them ("UPDRS-III 17 (13)")
// tally's order: the values levels names first, in that order; then most rows first, ties alphabetically or, with ties "code unit", as a
// JavaScript sort orders text
const tallyOrder = a => { const rank = new Map((a?.levels || []).map((x, i) => [norm(String(x).replace(/\s*\(.*$/s, '').trim() || String(x).trim()), i])), byText = a?.ties === 'code unit' ? (x, y) => (x < y ? -1 : x > y ? 1 : 0) : collator.compare;
  return (x, y) => { const i = rank.get(norm(x.k)) ?? Infinity, j = rank.get(norm(y.k)) ?? Infinity; return i !== j ? (i < j ? -1 : 1) : y.n - x.n || byText(x.k, y.k); }; };
function tallyDistinct(rs, c, d, a = null) {
  const n = new Map();
  for (const r of rs) { const v = c.get(r), dv = d.get(r); for (const x of Array.isArray(v) ? v : [v]) if (!isEmpty(x)) { const k = String(x).replace(/\s*\(.*$/s, '').trim() || String(x).trim(); const e = n.get(norm(k)) || { k, n: 0, d: new Set() }; e.n++; if (!isEmpty(dv)) e.d.add(norm(text(dv))); n.set(norm(k), e); } }
  return [...n.values()].sort(tallyOrder(a)).map(e => `${e.k} ${e.n} (${e.d.size})`).join('; ');
}
const FN_LABEL = { sd: 'SD', se: 'SE', iqr: 'IQR', q1: 'Lower quartile', q3: 'Upper quartile' };
function aggregate(fn, vals, sep = '; ', a = null) {
  if (fn === 'count') return vals.filter(v => !isEmpty(v)).length;
  if (fn === 'missing') return vals.filter(isEmpty).length;
  if (fn === 'count_distinct') return new Set(vals.filter(v => !isEmpty(v)).map(v => norm(text(v)))).size;
  if (fn === 'tally') {
    const n = new Map(); for (const v of vals) for (const x of Array.isArray(v) ? v : [v]) if (!isEmpty(x)) { const k = String(x).replace(/\s*\(.*$/s, '').trim() || String(x).trim(); const e = n.get(norm(k)) || { k, n: 0 }; e.n++; n.set(norm(k), e); }
    return [...n.values()].sort(tallyOrder(a)).map(e => `${e.k} ${e.n}`).join('; ');
  }
  if (fn === 'list') { const seen = new Map(); for (const v of vals) for (const x of Array.isArray(v) ? v : [v]) if (!isEmpty(x) && !seen.has(norm(x))) seen.set(norm(x), String(x)); return [...seen.values()].join(sep); }
  const xs = vals.map(toNumber).filter(x => x != null);
  if (!xs.length) return null;
  if (fn === 'sum') return xs.reduce((a, b) => a + b, 0);
  if (fn === 'mean') return xs.reduce((a, b) => a + b, 0) / xs.length;
  if (fn === 'min') return xs.reduce((a, b) => Math.min(a, b));
  if (fn === 'max') return xs.reduce((a, b) => Math.max(a, b));
  if (['sd', 'variance', 'se'].includes(fn)) {
    if (xs.length < 2) return null;
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    const variance = xs.reduce((sum, x) => sum + (x - mean) ** 2, 0) / (xs.length - 1);
    return fn === 'variance' ? variance : Math.sqrt(fn === 'se' ? variance / xs.length : variance);
  }
  // the order statistics as R's quantile() gives them by default (type 7, lib/quantile.mjs)
  xs.sort((a, b) => a - b);
  if (fn === 'iqr') return quantile(xs, 0.75) - quantile(xs, 0.25);
  return quantile(xs, fn === 'median' ? 0.5 : fn === 'q1' ? 0.25 : 0.75);
}

// ---- sort ------------------------------------------------------------------------
// "Title as first seen" ({ col, seen: true }): the column's values in the order each first appears in the rows before the sort, so a row the
// source gives later joins the rows of its own value (Sham #26: a slope per 12 weeks after the same moderator's slope per week)
const SEEN = /\s+as first seen$/i, CODE = /\s+by code unit$/i;
export function parseSort(sort) {
  if (sort == null || sort === '') return [];
  const list = typeof sort === 'string' ? splitTop(sort, ',') : Array.isArray(sort) ? sort : [sort];
  return list.filter(x => x != null && x !== '').map(x => {
    if (typeof x === 'object') return { col: String(x.col ?? x.column), desc: x.desc === true || /^desc/i.test(x.dir || ''), ...(x.seen === true ? { seen: true } : {}), ...(x.code === true ? { code: true } : {}) };
    const t = String(x), desc = t.startsWith('-'), body0 = desc ? t.slice(1).trim() : t, code = CODE.test(body0), body = code ? body0.replace(CODE, '') : body0;
    const seen = SEEN.test(body), name = seen ? body.replace(SEEN, '') : body, more = { ...(seen ? { seen } : {}), ...(code ? { code } : {}) };
    return desc ? { col: unquote(name.trim()), desc: true, ...more }
      : { col: unquote(name.replace(/\s+(asc|desc)$/i, '').trim()), desc: /\s+desc$/i.test(name), ...more };
  });
}
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
// "Level by code unit": text compared by UTF-16 code unit, as JavaScript's sort() orders it (capitals before small letters: "CSF" before "Cell"),
// where compareCells ignores case and reads digits as numbers (Sham #33's levels, sorted by its script with sort())
const compareCode = (a, b) => { const ea = isEmpty(a), eb = isEmpty(b); if (ea || eb) return ea - eb; const x = text(a), y = text(b); return x < y ? -1 : x > y ? 1 : 0; };
const comparerOf = o => (o.code ? compareCode : compareCells);
export function compareCells(a, b) {
  const ea = isEmpty(a), eb = isEmpty(b);
  if (ea || eb) return ea - eb;            // empty last, whichever direction
  const na = toNumber(Array.isArray(a) ? a[0] : a), nb = toNumber(Array.isArray(b) ? b[0] : b);
  if (na != null && nb != null) return sameNumber(na, nb) ? 0 : na - nb;
  return collator.compare(text(a), text(b));
}

// ---- the query ---------------------------------------------------------------------
const listOf = x => x == null || x === '' ? [] : Array.isArray(x) ? x : typeof x === 'string' ? splitTop(x, ',').map(unquote) : [x];
/** Accepts snake_case aliases, which models write as often as camelCase. */
export function normalizeQuery(q = {}) {
  if (!q || typeof q !== 'object' || Array.isArray(q)) fail('A query is an object, e.g. { "from": "studies", "select": ["Study", "Year"] }.');
  const known = new Set(['from', 'template', 'collection', 'dataset', 'scope', 'select', 'where', 'groupBy', 'group_by', 'aggregate', 'aggregates', 'total', 'sort', 'order_by', 'orderBy', 'limit', 'offset', 'run', 'first', 'having', 'pivot', 'at', 'compute', 'groupingSets', 'grouping_sets', 'join', 'transpose']);
  const unknown = Object.keys(q).filter(k => !known.has(k));
  if (unknown.length) fail(`Unknown query key${unknown.length > 1 ? 's' : ''} ${unknown.map(k => `"${k}"`).join(', ')}. Keys: from, template, collection, dataset, scope, run, at, join, compute, select, where, first, groupBy, groupingSets, aggregate, having, pivot, transpose, total, sort, limit, offset.`);
  return { from: q.from || 'studies', template: q.template ?? null, collection: q.collection ?? null, dataset: q.dataset ?? null, scope: q.scope === 'all' ? 'all' : 'included',
    select: listOf(q.select), where: q.where ?? null, groupBy: listOf(q.groupBy ?? q.group_by), aggregate: listOf(q.aggregate ?? q.aggregates), total: q.total === true || q.total === 'true' ? true : null,
    sort: q.sort ?? q.orderBy ?? q.order_by ?? null, limit: q.limit, offset: q.offset, ...(q.run != null && q.run !== '' ? { run: String(q.run) } : {}),
    first: listOf(q.first), having: q.having ?? null, pivot: q.pivot ?? null, ...(q.at != null && q.at !== '' ? { at: String(q.at) } : {}),
    ...(q.compute != null && !(Array.isArray(q.compute) && !q.compute.length) ? { compute: Array.isArray(q.compute) ? q.compute : [q.compute] } : {}),
    ...((q.groupingSets ?? q.grouping_sets) != null ? { groupingSets: q.groupingSets ?? q.grouping_sets } : {}),
    ...(q.join != null && !(Array.isArray(q.join) && !q.join.length) ? { join: Array.isArray(q.join) ? q.join : [q.join] } : {}),
    ...(q.transpose != null ? { transpose: q.transpose } : {}) };
}

/**
 * Runs a query. `opts.limit` caps the rows returned (default all, at most
 * LIMIT unless opts.all); `refs` are the record ids behind each row, for
 * hover cards and "open these studies".
 */
export function runQuery(s, query, opts = {}) {
  const q = normalizeQuery(query), live = s, notes = [];
  if (q.at) s = carryLoaded(live, asOfState(s, q.at));   // the project as it was at a commit of its history, or on a date (lib/as-of.mjs); the proofs loaded for it carried
  // a joined query reads the project as given (now), or as its own `at` names: never the outer query's `at`
  const src = withComputed(withJoins(source(s, q), q.join, live, opts.depth || 0, notes), q.compute), col = resolver(src.cols, src.table?.id);
  if (src.notes?.length) notes.push(...src.notes);   // what a source could not do (a GRADE population that could not be counted)
  const where = parseWhere(q.where).map(w => ({ ...w, c: col(w.col) }));
  let rows = src.rows.filter(r => where.every(w => matches(w.c.get(r), w.op, w.value)));
  // a source that says how its rows were computed (the change syntheses, a run's results): the methods of the rows the query keeps
  const methods = typeof src.methods === 'function' ? src.methods(rows) : [];
  // the sort keys that name a source column order the rows before first takes the first of each key and before an aggregate's firstBy does
  const ordered = q.first.length > 0 || q.aggregate.some(a => a && typeof a === 'object' && listOf(a.firstBy ?? a.first_by).length);
  if (q.first.length) rows = firstRows(rows, q, col); else if (ordered) rows = presorted(rows, q, col);
  // A list column filtered by = or in keeps only the values asked for: a study
  // in Table 1 and Table 5, asked for Tables 1–4, counts under Table 1 only.
  const narrowed = new Map();
  for (const w of where) if (w.c.type === 'list' && (w.op === '=' || w.op === 'in')) {
    const want = (w.op === 'in' ? (Array.isArray(w.value) ? w.value : String(w.value ?? '').split('|')) : [w.value]).map(norm);
    const base = narrowed.get(w.c.id)?.get || w.c.get;
    narrowed.set(w.c.id, { ...w.c, get: r => base(r).filter(x => want.includes(norm(x))) });
  }
  const colOf = ref => { const c = col(ref); return narrowed.get(c.id) || c; };
  const nonNumeric = new Map();
  const noteNumber = (c, v) => { if (!isEmpty(v) && toNumber(Array.isArray(v) ? null : v) == null) { const l = nonNumeric.get(c.label) || []; if (l.length < 200) l.push(text(v)); nonNumeric.set(c.label, l); } };
  let columns, out, refs, totalRow = null;
  // a source that names the cells each of its rows read (keysOf): each result row keeps those of the rows it was made of, by the row's own
  // array, so a having, a sort or a slice keeps them; a pivot or a transpose makes new rows, which name none
  // the cells are found only for the rows returned (a pooled row's take a few milliseconds each); a row made of one whose cells are not known
  // names none (null), so its press falls back to its studies' values
  const behind = src.keysOf ? new WeakMap() : null, keep = (x, rs) => { if (behind) behind.set(x, rs); return x; };
  const keysBehind = x => { const rs = behind.get(x); if (!rs) return null; const ks = rs.map(r => src.keysOf(r)); return ks.some(k => k == null) ? null : [...new Set(ks.flat())]; };
  const rowSet = new WeakMap();   // a grouping set's rows keep the order of the sets; the sort orders the rows within each
  if (q.groupBy.length || q.aggregate.length || q.groupingSets) {
    const sets = q.groupingSets ? groupingSetsOf(q, colOf, col) : null, keys = sets ? [] : q.groupBy.map(colOf);
    const aggs = (q.aggregate.length ? q.aggregate : ['count']).map(parseAggregate).map(a => (a.fn === 'calc' || a.fn === 'compose' ? a : { ...a, ...(a.fn === 'pooled_sd' ? pairOf(a, colOf) : { c: a.col ? colOf(a.col) : null }) }));
    for (const a of aggs) if (!a.c && a.fn !== 'count' && a.fn !== 'calc' && a.fn !== 'compose') fail(`${a.fn} needs a column, e.g. ${a.fn}(Year).`);
    for (const a of aggs) { if (a.firstBy) a.fb = a.firstBy.map(colOf); if (a.where) a.w = a.where.map(w => ({ ...w, c: col(w.col) })); if (a.distinct) a.dc = colOf(a.distinct); }
    const aggLabel = a => a.as || (a.col ? `${FN_LABEL[a.fn] || cap(a.fn.replace('_', ' '))} ${a.c.label}` : a.fn === 'count' ? 'Count' : cap(a.fn));
    // calc reads the aggregates written before it, by their labels
    aggs.forEach((a, i) => { if (a.fn === 'calc') a.at = a.refs.map(name => { const j = aggs.findIndex((b, k) => k < i && norm(aggLabel(b)) === norm(name)); if (j < 0) fail(`calc "${a.expr}": {${name}} is not an aggregate written before it. Before it: ${aggs.slice(0, i).map(aggLabel).join(', ') || 'none'}`);
      if (aggs.some((b, k) => k !== j && norm(aggLabel(b)) === norm(name))) fail(`calc "${a.expr}": two aggregates are called {${name}}; name them apart with as`);
      if (['list', 'tally', 'compose'].includes(aggs[j].fn)) fail(`calc "${a.expr}": {${name}} is text (${aggs[j].fn}), not a number`); return j; }); });
    // compose reads the aggregates written before it, by their labels, in its parts and its cases' wheres
    aggs.forEach((a, i) => { if (a.fn !== 'compose') return;
      const before = name => { const hits = aggs.map((b, k) => (k < i && norm(aggLabel(b)) === norm(name) ? k : -1)).filter(k => k >= 0);
        if (!hits.length) fail(`compose "${a.as}": {${name}} is not an aggregate written before it. Before it: ${aggs.slice(0, i).map(aggLabel).join(', ') || 'none'}`);
        if (hits.length > 1) fail(`compose "${a.as}": two aggregates are called {${name}}; name them apart with as`); return hits[0]; };
      for (const w of [...a.ways, { parts: a.other || [] }]) { for (const p of w.parts) if (p.ref) p.j = before(p.ref); for (const c of w.where || []) c.j = before(c.col); } });
    const ids = new Map(), uid = id => { const n = (ids.get(id) || 0) + 1; ids.set(id, n); return n === 1 ? id : `${id}_${n}`; };
    columns = [...(sets ? [{ id: 'grouped_by', label: 'Grouped by', type: 'text' }, { id: 'level', label: 'Level', type: 'text' }] : keys.map(k => ({ id: k.id, label: k.label, type: k.type === 'list' ? 'text' : k.type }))),
      ...aggs.map(a => ({ id: uid(a.fn === 'calc' || a.fn === 'compose' ? a.fn : a.col ? `${a.fn}_${a.c.id}` : a.fn), label: aggLabel(a), type: ['list', 'tally', 'compose'].includes(a.fn) ? 'text' : 'number', aggregate: a.fn }))];
    out = []; refs = [];
    // a cell not read as a number is noted once per row and column, however many functions, groups or sets read it
    const notedRows = new Map();
    const cell = (a, g, done) => {
      if (a.fn === 'calc') return a.run(a.at.map(j => (typeof done[j] === 'number' && Number.isFinite(done[j]) ? done[j] : null)));
      if (a.fn === 'compose') { const w = a.ways.find(k => k.where.every(c => matches(done[c.j], c.op, c.value))), parts = w ? w.parts : a.other;
        return parts ? parts.map(p => (p.ref ? aggText(done[p.j], p.fmt) : p.text)).join('') : ''; }
      const kept = a.w ? g.rows.filter(r => a.w.every(w => matches(w.c.get(r), w.op, w.value))) : g.rows;
      if (a.fn === 'count' && !a.c) return kept.length;
      const rs = a.fb ? firstWithValue(kept, a) : kept;
      if (a.fn === 'pooled_sd') return pooledSd(rs.map(r => [a.c.get(r), a.c2.get(r)]));
      if (a.dc) return tallyDistinct(rs, a.c, a.dc, a);
      const vals = rs.map(r => a.c.get(r));
      if (!['count', 'count_distinct', 'missing', 'list', 'tally'].includes(a.fn)) {
        let seen = notedRows.get(a.c); if (!seen) notedRows.set(a.c, seen = new WeakSet());
        rs.forEach((r, k) => { if (!seen.has(r)) { seen.add(r); noteNumber(a.c, vals[k]); } });
      }
      return aggregate(a.fn, vals, a.sep, a);
    };
    const row = (g, lead = g.key.map(x => x == null ? '' : x)) => { const done = []; for (const a of aggs) done.push(cell(a, g, done)); return [...lead, ...done]; };
    const refsOf = rs => [...new Set(rs.flatMap(r => [src.refOf(r)].flat()).filter(Boolean))];
    if (sets) sets.forEach((set, si) => {
      const rs = set.where ? rows.filter(r => set.where.every(w => matches(w.c.get(r), w.op, w.value))) : rows, groups = groupsOf(rs, set.keys);
      if (set.where && !set.keys.length && !groups.size) groups.set('[]', { key: [], rows: [] });   // a set with no key and its own where is a row even when no row meets it
      for (const g of groups.values()) {
        const x = keep(row(g, [set.as, set.keys.length ? g.key.map(v => (v == null ? '' : text(v))).join(', ') : set.level]), g.rows); rowSet.set(x, si); out.push(x); refs.push(refsOf(g.rows)); } });
    else for (const g of groupsOf(rows, keys).values()) { out.push(keep(row(g), g.rows)); refs.push(refsOf(g.rows)); }
    // total: one more row over every row (a row in several groups counted once), its first key "Total"; it stays last whatever the sort
    if (q.total && keys.length) totalRow = { row: keep(row({ key: keys.map((_, i) => (i === 0 ? 'Total' : null)), rows }), rows), refs: [...new Set(rows.flatMap(r => [src.refOf(r)].flat()).filter(Boolean))] };
  } else {
    const picked = (q.select.length ? q.select : defaultSelect(q.from, src)).map(x => typeof x === 'object' && x ? { c: colOf(x.col ?? x.column), as: x.as || x.label } : { c: colOf(x) });
    columns = picked.map(({ c, as }) => ({ id: c.id, label: as || c.label, type: c.type }));
    // a sort key that is a source column the select leaves out (a table sorted by year that does not print it): carried as a hidden
    // column for the sort, then dropped (design step 4, "A table is a small query", 5 Dec 2026)
    if (!ordered && !q.pivot && q.transpose == null) for (const o of parseSort(q.sort)) {
      if (columns.some(c => norm(c.label) === norm(o.col) || norm(c.id) === norm(o.col))) continue;
      let c = null; try { c = colOf(o.col); } catch { c = null; }
      if (c) { picked.push({ c }); columns.push({ id: c.id, label: o.col, type: c.type, sortOnly: true }); }
    }
    out = rows.map(r => keep(picked.map(({ c }) => c.get(r) ?? ''), [r]));
    refs = rows.map(r => [src.refOf(r)].flat().filter(Boolean));
  }
  if (q.groupingSets && (q.groupBy.length || q.total || q.pivot)) fail('groupingSets: groupBy, total and pivot are not combined with it (the empty set [] is the row over every row)');
  if (totalRow && ((q.having != null && q.having !== '') || q.pivot)) fail('total cannot be combined with having or pivot: the Total row would count rows the result leaves out');
  if (q.having != null && q.having !== '') ({ out, refs } = havingRows(columns, out, refs, q.having));
  if (q.pivot) ({ columns, out, refs } = pivotRows(columns, out, refs, q.pivot));
  if (q.transpose != null) {
    if (q.pivot || totalRow || (q.sort != null && q.sort !== '' && !(Array.isArray(q.sort) && !q.sort.length))) fail('transpose: pivot, total and sort are not combined with it (its rows are the columns, in their order)');
    ({ columns, out, refs } = transposeRows(columns, out, refs, q.transpose));
  }
  // Sort by result columns (label or id), or by a source column when rows are not grouped.
  const order = parseSort(q.sort).map(o => {
    const i = columns.findIndex(c => norm(c.label) === norm(o.col) || norm(c.id) === norm(o.col));
    if (i < 0 && ordered && (() => { try { return col(o.col); } catch { return null; } })()) return null;   // a source column first sorted the rows by
    if (i < 0) fail(`Sort by "${o.col}": not a column of the result. Result columns: ${columns.map(c => c.label).join(', ')}`);
    return { i, desc: o.desc, seen: o.seen, cmp: o.seen ? compareCells : comparerOf(o) };   // a first-seen key compares ranks, numbers
  }).filter(Boolean);
  if (q.groupingSets) order.unshift({ set: true });
  if (order.length) {
    // a first-seen key compares the rank of each row's value: where that value first appears (an empty value stays empty, so it sorts last)
    const keyOf = o => { if (o.set) return r => rowSet.get(r); if (!o.seen) return r => r[o.i]; const rank = new Map(); out.forEach(r => { const k = text(r[o.i]); if (!isEmpty(r[o.i]) && !rank.has(k)) rank.set(k, rank.size); }); return r => (isEmpty(r[o.i]) ? null : rank.get(text(r[o.i]))); };
    const keys = order.map(o => ({ ...o, get: keyOf(o), cmp: o.cmp || compareCells }));
    const idx = out.map((_, i) => i).sort((a, b) => { for (const o of keys) { const x = o.get(out[a]), y = o.get(out[b]), d = o.cmp(x, y); if (d) return o.desc && !isEmpty(x) && !isEmpty(y) ? -d : d; } return a - b; });
    out = idx.map(i => out[i]); refs = idx.map(i => refs[i]);
  }
  // the rows stay the same arrays (a source's keysOf is held by row), so the hidden sort columns are cut out in place
  if (columns.some(c => c.sortOnly)) { const gone = columns.map((c, i) => (c.sortOnly ? i : -1)).filter(i => i >= 0).reverse(); for (const r of out) for (const i of gone) r.splice(i, 1); columns = columns.filter(c => !c.sortOnly); }
  if (totalRow) { out.push(totalRow.row); refs.push(totalRow.refs); }
  for (const [label, vals] of nonNumeric) notes.push(`${vals.length} value${vals.length === 1 ? '' : 's'} of ${label} not read as a number: ${[...new Set(vals)].slice(0, 6).map(v => `"${v.replace(/\s+/g, ' ').slice(0, 30)}"`).join(', ')}${new Set(vals).size > 6 ? ', …' : ''}`);
  const total = out.length, offset = Math.max(0, Math.floor(Number(q.offset ?? opts.offset) || 0));
  const cap0 = opts.all ? Infinity : LIMIT;
  // limit 0 asks for the count alone.
  const want = q.limit ?? opts.limit;
  const limit = Number(want) === 0 && want !== '' && want != null ? 0 : Math.max(1, Math.min(cap0, Math.floor(Number(want) || (opts.all ? Infinity : LIMIT))));
  return { columns, rows: out.slice(offset, offset + limit), refs: refs.slice(offset, offset + limit), ...(behind ? { keys: out.slice(offset, offset + limit).map(keysBehind) } : {}), total, offset,
    next_offset: limit && offset + limit < total ? offset + limit : null, notes, methods, from: q.from, template: src.table ? { id: src.table.id, name: src.table.name } : null };
}
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);

// ---- compute (docs/Datasets_as_queries_2026-11.md, batch 8) -----------------------------------------------------------------
// compute: [{ as, compose }] adds a text column to each row of the source before where, first, groupBy and the aggregates read it:
// compose is text with parts {column} or {column:format, format}, a column of the source (or an earlier computed one) by label or id,
// "{{" and "}}" a brace. The formats cut text, in the order written: "clause" keeps the text before its first ";", "70 chars" its first
// 70 characters (UTF-16 units, as String.slice). No trimming: "{Study and arm}: {Outcome:clause, 70 chars}" (Sham #11's outcome list)
const COMPUTE_FORMAT = /^(?:clause|(\d+) chars|leading number)$/i;
function computeParts(t, literal = false) {
  const parts = []; let lit = '';
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if ((ch === '{' || ch === '}') && t[i + 1] === ch) { lit += ch; i++; continue; }
    if (ch === '}') fail(`compute "${t}": a "}" with no "{" (write "}}" for a brace)`);
    if (ch !== '{') { lit += ch; continue; }
    const end = t.indexOf('}', i); if (end < 0) fail(`compute "${t}": a "{" with no "}" (write "{{" for a brace)`);
    const inner = t.slice(i + 1, end), colon = inner.lastIndexOf(':');   // lint-cells: not a cell key (a part before its formats)
    const fmts = colon > 0 ? inner.slice(colon + 1).split(',').map(x => x.trim()) : [];
    const known = fmts.length && fmts.every(f => COMPUTE_FORMAT.test(f)), ref = (known ? inner.slice(0, colon) : inner).trim();
    if (!ref) fail(`compute "${t}": an empty part {}`);
    if (lit) { parts.push({ text: lit }); lit = ''; }
    parts.push({ ref, fmts: known ? fmts : [] }); i = end;
  }
  if (lit) parts.push({ text: lit });
  if (!literal && !parts.some(p => p.ref)) fail(`compute "${t}" names no column: write {column} or {column:clause, 70 chars}`);
  return parts;
}
// "leading number": the number the text begins with ("6 entered the first crossover" → 6; "12.5 weeks" → 12.5), else empty
const cutText = (v, fmts) => fmts.reduce((x, f) => { const n = COMPUTE_FORMAT.exec(f)[1]; if (/^leading number$/i.test(f)) return /^\s*(-?\d+(?:\.\d+)?)/.exec(x)?.[1] ?? ''; return n ? x.slice(0, Number(n)) : x.split(';')[0]; }, text(v));
function withComputed(src, compute) {
  if (!compute?.length) return src;
  const cols = [...src.cols];
  compute.forEach((c, i) => {
    const cases = c && typeof c === 'object' && c.cases !== undefined;
    if (!c || typeof c !== 'object' || typeof c.as !== 'string' || !c.as.trim() || (cases ? !Array.isArray(c.cases) || !c.cases.length || c.compose != null : typeof c.compose !== 'string')) fail('compute: each entry is { as: "a column name", compose: "{column}: {other column:clause}" } or { as, cases: [{ where: "Column = value", compose: "text or {column}" }, …], else: "text or {column}" }');
    const as = c.as.trim(), col = resolver(cols, src.table?.id);
    if (cols.some(x => [x.id, x.label, x.short, ...(x.aliases || [])].some(k => k && norm(k) === norm(as)))) fail(`compute: "${as}" is a column of the source already; name the computed column otherwise`);
    const partsOf = (t, literal) => computeParts(t, literal).map(p => (p.ref ? { ...p, c: col(p.ref) } : p));
    const made = (parts, r) => parts.map(p => (p.ref ? cutText(p.c.get(r), p.fmts) : p.text)).join('');
    if (!cases) { const parts = partsOf(c.compose); cols.push({ id: `computed_${i + 1}`, label: as, type: 'text', get: r => made(parts, r) }); return; }
    // cases: the first case whose where the row meets gives the text (its compose may be text alone); else, or empty, when none does
    const extra = Object.keys(c).filter(k => !['as', 'cases', 'else'].includes(k));
    if (extra.length) fail(`compute "${as}": unknown key ${extra.map(k => `"${k}"`).join(', ')}; a column by cases is { as, cases: [{ where, compose }], else }`);
    const ways = c.cases.map((k, j) => {
      if (!k || typeof k !== 'object' || Array.isArray(k) || typeof k.compose !== 'string' || k.where == null || k.where === '' || Object.keys(k).some(x => x !== 'where' && x !== 'compose')) fail(`compute "${as}": case ${j + 1} is { where: "Column = value", compose: "text or {column}" }`);
      return { w: parseWhere(k.where).map(w => ({ ...w, c: col(w.col) })), parts: partsOf(k.compose, true) };
    });
    if (c.else != null && typeof c.else !== 'string') fail(`compute "${as}": else is text or {column}, the text when no case meets the row`);
    const other = c.else == null ? [] : partsOf(c.else, true);
    cols.push({ id: `computed_${i + 1}`, label: as, type: 'text', get: r => made(ways.find(k => k.w.every(w => matches(w.c.get(r), w.op, w.value)))?.parts || other, r) });
  });
  return { ...src, cols };
}

// ---- join (docs/Datasets_as_queries_2026-11.md, batch 10) -----------------------------------------------------------------
// join: [{ query, on, kind, select }] adds the columns of another query's result to each row of the source, by a key, before compute,
// where, first, groupBy and the aggregates read them. query: any query, run on the project as given (now), or as its own `at` names, never
// as the outer query's `at`; every row of its result. on: "Column" (the same name on both sides) or ["Outer column", "Joined column"]. A key
// is compared as a number when both read as one ("12", 12 and "12.0" are one key), else as text, case and runs of space aside (accents and
// dashes count); an empty key matches nothing; a list is not a key. A key
// is on one row of the joined result at most (group the joined query by it), so a join never adds rows. kind: left (the default: every row,
// empty cells where no key matches), inner (the rows whose key matches) or anti (the rows whose key does not: the set difference of two
// queries, as the studies included at one commit and not at the next). select: the joined columns to add (label or id, or { col, as });
// the default is every one but the key; an anti join adds none. The joined query's notes are the outer query's, its refs are not.
const JOIN_KEYS = new Set(['query', 'on', 'kind', 'select']), JOIN_DEPTH = 3;
// a key as compared: a number as its value ("2001.0", 2001 and " 2001" are one key), else the text trimmed, case aside and runs of space as one
// (not normName: "-1" and "1", "A-1" and "A 1", "Müller" and "Muller" stay apart)
const joinKey = v => { const n = typeof v === 'number' ? v : /^\s*[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?\s*$/i.test(String(v)) ? Number(v) : NaN;
  return Number.isFinite(n) ? `#${n}` : String(v).trim().replace(/\s+/g, ' ').toLowerCase(); };
function withJoins(src, joins, live, depth, notes) {
  if (!joins?.length) return src;
  if (depth >= JOIN_DEPTH) fail(`join: joined queries nest ${JOIN_DEPTH} deep at most`);
  let rows = src.rows;
  const cols = [...src.cols];
  joins.forEach((j, i) => {
    const at = `join ${i + 1}`;
    if (!j || typeof j !== 'object' || Array.isArray(j) || !j.query || typeof j.query !== 'object' || Array.isArray(j.query)) fail(`${at}: a join is { query: { from: … }, on: "Column" or ["Outer column", "Joined column"], kind: left|inner|anti, select: [columns] }`);
    const unknown = Object.keys(j).filter(k => !JOIN_KEYS.has(k));
    if (unknown.length) fail(`${at}: unknown key ${unknown.map(k => `"${k}"`).join(', ')}. Keys: query, on, kind, select`);
    const kind = j.kind ?? 'left';
    if (!['left', 'inner', 'anti'].includes(kind)) fail(`${at}: kind is left, inner or anti, not "${kind}"`);
    const on = typeof j.on === 'string' && j.on.trim() ? [j.on, j.on] : Array.isArray(j.on) && j.on.length === 2 && j.on.every(x => typeof x === 'string' && x.trim()) ? j.on : null;
    if (!on) fail(`${at}: on is "Column" (the same name on both sides) or ["Outer column", "Joined column"]`);
    if (kind === 'anti' && listOf(j.select).length) fail(`${at}: an anti join adds no columns (its rows have no match); leave select out`);
    const left = resolver(cols, src.table?.id)(on[0]);
    // a joined query that neither selects nor groups is read for its key and the columns select names
    const grouped = ['groupBy', 'group_by', 'aggregate', 'aggregates', 'groupingSets', 'grouping_sets', 'pivot', 'total'].some(k => j.query[k] != null && j.query[k] !== false && !(Array.isArray(j.query[k]) && !j.query[k].length));
    const bare = !grouped && !listOf(j.query.select).length;
    if (bare && kind !== 'anti' && !listOf(j.select).length) fail(`${at}: name the columns to add with select (the joined query selects none)`);
    const sub = bare ? { ...j.query, select: [on[1], ...listOf(j.select).map(x => (x && typeof x === 'object' ? x.col ?? x.column : x))] } : j.query;
    const r = runQuery(live, sub, { all: true, depth: depth + 1 });
    for (const n of r.notes) notes.push(`${at}: ${n}`);
    const indexOf = ref => { const n = norm(ref); let k = r.columns.findIndex(c => c.label === ref || c.id === ref); if (k < 0) k = r.columns.findIndex(c => norm(c.label) === n || norm(c.id) === n);
      if (k < 0) fail(`${at}: the joined query has no column "${ref}". Its columns: ${r.columns.map(c => c.label).join(', ')}`); return k; };
    const ki = indexOf(on[1]);
    const keyOf = (v, side) => { if (Array.isArray(v)) fail(`${at}: ${side} holds lists; a key is one value`); return isEmpty(v) ? null : joinKey(v); };
    const byKey = new Map();
    for (const row of r.rows) {
      const k = keyOf(row[ki], `the joined column ${r.columns[ki].label}`);
      if (k == null) continue;
      if (byKey.has(k)) fail(`${at}: the key "${text(row[ki])}" is on two rows of the joined query; a join adds one row's columns (group the joined query by ${r.columns[ki].label})`);
      byKey.set(k, row);
    }
    const seen = new Map(), hit = row => { if (!seen.has(row)) { const k = keyOf(left.get(row), `the column ${left.label}`); seen.set(row, k == null ? null : byKey.get(k) || null); } return seen.get(row); };
    if (kind === 'inner') rows = rows.filter(hit); else if (kind === 'anti') rows = rows.filter(row => !hit(row));
    if (kind === 'anti') return;
    const picked = j.select != null ? listOf(j.select).map(x => { const ob = x && typeof x === 'object'; const k = indexOf(ob ? x.col ?? x.column : x); return { k, as: (ob && (x.as || x.label)) || r.columns[k].label }; })
      : r.columns.map((c, k) => ({ k, as: c.label })).filter(x => x.k !== ki);
    for (const p of picked) {
      if (cols.some(x => [x.id, x.label, x.short, ...(x.aliases || [])].some(n => n && norm(n) === norm(p.as)))) fail(`${at}: "${p.as}" is a column of the source already; name the joined column with { col, as }, or list the columns to add with select`);
      cols.push({ id: `joined_${i + 1}_${p.k + 1}`, label: p.as, type: r.columns[p.k].type, get: row => { const h = hit(row); return h ? h[p.k] ?? '' : ''; } });
    }
  });
  return { ...src, rows, cols };
}
/** A query and the queries its joins run, depth first: what must be ready before it runs in a call made once (a lazy source, an `at`). */
// The columns of a source read from a cell's proof (lib/cells.mjs proofOf): a query that names one needs its studies' proofs loaded, and
// runQuery stays synchronous, so the asynchronous entry point awaits loadQueryProofs first (design thread, 5 Dec 2026). A query that
// names none loads nothing; one that names one on a study not loaded fails (strictProofs) or warns.
export const PROOF_COLUMNS = { values: ['extractor', 'source', 'at', 'Extractor', 'Source', 'Recorded'] };
const namesIn = q => JSON.stringify([q.select, q.where, q.groupBy, q.group_by, q.groupingSets, q.aggregate, q.aggregates, q.compute, q.first, q.having, q.sort, q.pivot, q.transpose, (q.join == null ? [] : [].concat(q.join)).map(j => j?.select ?? null)]);
/** Whether the query (or a query it joins) asks for a column read from the proofs. */
export function queryNeedsProofs(query) {
  const all = queriesOf(normalizeQuery(query)), text = all.map(namesIn).join(' ');
  return all.some(x => PROOF_COLUMNS[x.from]) && Object.values(PROOF_COLUMNS).flat().some(n => new RegExp(`(^|[^A-Za-z_])${n}([^A-Za-z_]|$)`, 'i').test(text));
}
/** Load the proofs a query reads, study by study (nothing when it names no proof column). Await it before runQuery in an asynchronous entry point. */
export async function loadQueryProofs(s, query) {
  if (!s || !queryNeedsProofs(query)) return s;
  for (const study of cellsByStudy(s).keys()) await loadProofs(s, study);
  return s;
}
/** runQuery after loadQueryProofs: the entry point for the MCP, the command line and the outputs renderer. */
export async function runQueryLoaded(s, query, opts) { await loadQueryProofs(s, query); return runQuery(s, query, opts); }

export function queriesOf(q, depth = 0) {
  if (!q || typeof q !== 'object' || Array.isArray(q) || depth > JOIN_DEPTH) return [];
  return [q, ...(q.join == null ? [] : [].concat(q.join)).flatMap(j => queriesOf(j?.query, depth + 1))];
}

// ---- first, having, pivot, pooled_sd, at (docs/Datasets_as_queries_2026-11.md, step 5) -------------------------------------
// first: [columns] keeps the first row of each combination of their values, in the source's order after the sort keys that name a
// source column (the first outcome of each arm: first ["Study", "Arm"], sort ["Outcome slot"])
function presorted(rows, q, col) {
  const by = [];
  for (const o of parseSort(q.sort)) { if (o.seen) continue; try { by.push({ c: col(o.col), desc: o.desc, cmp: comparerOf(o) }); } catch { /* a result column: sorted later */ } }
  return by.length ? rows.map((r, i) => ({ r, i })).sort((a, b) => { for (const o of by) { const x = o.c.get(a.r), y = o.c.get(b.r), d = o.cmp(x, y); if (d) return o.desc && !isEmpty(x) && !isEmpty(y) ? -d : d; } return a.i - b.i; }).map(x => x.r) : rows;
}
function firstRows(rows, q, col) {
  const keys = q.first.map(c => col(c)), order = presorted(rows, q, col);
  const seen = new Set();
  return order.filter(r => { const k = JSON.stringify(keys.map(c => { const v = c.get(r); return isEmpty(v) ? null : norm(text(v)); })); if (seen.has(k)) return false; seen.add(k); return true; });
}
// an aggregate's firstBy: [columns] reads, of each combination of their values, the first row whose own column has a value, in the
// order of the rows (the source sort keys first): Sham #33's percent of baseline and percent of range each take a trial's first outcome
// with that value, so the two may come from different outcomes of one trial
function firstWithValue(rows, a) {
  const seen = new Set();
  return rows.filter(r => { if (isEmpty(a.c.get(r))) return false; const k = JSON.stringify(a.fb.map(c => { const v = c.get(r); return isEmpty(v) ? null : norm(text(v)); })); if (seen.has(k)) return false; seen.add(k); return true; });
}
// the rows of each combination of the keys' values, in the order each combination first appears; a list column (collection) puts the
// row in each of its values
function groupsOf(rows, keys) {
  const groups = new Map();
  for (const r of rows) {
    let combos = [[]];
    for (const k of keys) { const v = k.get(r), vs = Array.isArray(v) ? (v.length ? v : [null]) : [v]; combos = combos.flatMap(c => vs.map(x => [...c, isEmpty(x) ? null : x])); }
    for (const c of combos) { const id = JSON.stringify(c.map(x => x == null ? null : norm(x))); if (!groups.has(id)) groups.set(id, { key: c, rows: [] }); groups.get(id).rows.push(r); }
  }
  return groups;
}
// groupingSets: [[], ["Modality"], { by: ["Indication class"], as: "Class" }, { by: [], as: "All", level: "All trials" }]: the aggregates
// over each set of keys in turn, one result with a "Grouped by" column (as, else the keys' labels joined, "All" for no key) and a
// "Level" column (the keys' values joined with ", "; level, else "All", for no key). The sets keep their order; sort orders within each
// set. A set's where (24 Nov 2026, Sham #21) takes the rows that meet it ("Design = crossover"), after first; such a set with no key is a row
// even when none does. An aggregate's where reads its column's whole value, as the query's where does, not the values the query's where kept
function groupingSetsOf(q, colOf, col) {
  const list = Array.isArray(q.groupingSets) ? q.groupingSets : fail('groupingSets: a list of sets, each a list of columns ([] for every row) or { by, as, level }');
  if (!list.length) fail('groupingSets: name at least one set ([] for every row)');
  return list.map(x => {
    const o = Array.isArray(x) ? { by: x } : x && typeof x === 'object' ? x : typeof x === 'string' ? { by: [x] } : fail('groupingSets: each set is a list of columns or { by, as, level }');
    const unknown = Array.isArray(x) || typeof x === 'string' ? [] : Object.keys(o).filter(k => !['by', 'as', 'level', 'where'].includes(k));
    if (unknown.length) fail(`groupingSets: unknown key${unknown.length > 1 ? 's' : ''} ${unknown.map(k => `"${k}"`).join(', ')}; a set is { by, as, level, where }`);
    const keys = listOf(o.by).map(colOf), where = parseWhere(o.where).map(w => ({ ...w, c: col(w.col) }));
    return { keys, as: o.as != null ? String(o.as) : keys.map(k => k.label).join(' and ') || 'All', level: o.level != null ? String(o.level) : 'All', ...(where.length ? { where } : {}) };
  });
}
// having: the where syntax over the result's columns (after grouping), by label or id: "Trials>=3"
function havingRows(columns, out, refs, having) {
  const conds = parseWhere(having).map(w => {
    const i = columns.findIndex(c => norm(c.label) === norm(w.col) || norm(c.id) === norm(w.col));
    if (i < 0) fail(`Having "${w.col}": not a column of the result. Result columns: ${columns.map(c => c.label).join(', ')}`);
    return { ...w, i };
  });
  const keep = out.map((r, k) => conds.every(w => matches(r[w.i], w.op, w.value)) ? k : -1).filter(k => k >= 0);
  return { out: keep.map(k => out[k]), refs: keep.map(k => refs[k]) };
}
// pivot: { on: column, values: [columns] }: long to wide; one row per combination of the other columns, a column "<value of on> <value
// column>" for each value of on in the order first met (the benchmark by class: on "Analysis", values ["Estimate", "PI"])
// transpose: { label, by, rows? } turns the result: each row becomes a column named by its value of `by`, and each other column a row whose
// first cell, under `label`, is that column's name; rows: the columns to keep, in order (default every column but `by` and Grouped by).
// Several sets of one profile side by side (Sham #22: the features of the movement-disorder trials, all and by diagnosis)
const TRANSPOSE_KEYS = new Set(['label', 'by', 'rows']);
function transposeRows(columns, out, refs, t) {
  if (!t || typeof t !== 'object' || Array.isArray(t) || typeof t.label !== 'string' || !t.label.trim() || typeof t.by !== 'string' || !t.by.trim()) fail('transpose is { label: "Feature", by: "Level", rows: ["Trials", …] }');
  const unknown = Object.keys(t).filter(k => !TRANSPOSE_KEYS.has(k));
  if (unknown.length) fail(`transpose: unknown key ${unknown.map(k => `"${k}"`).join(', ')}. Keys: label, by, rows`);
  const at = ref => { const n = norm(ref); const i = columns.findIndex(c => c.label === ref || c.id === ref || norm(c.label) === n || norm(c.id) === n);
    if (i < 0) fail(`transpose: "${ref}" is not a column of the result. Its columns: ${columns.map(c => c.label).join(', ')}`); return i; };
  const bi = at(t.by), names = out.map(r => text(r[bi]));
  if (new Set(names.map(x => norm(x))).size !== names.length || names.some(x => !x.trim())) fail(`transpose: the values of ${columns[bi].label} name the columns, so each is given and once: ${names.join(', ')}`);
  if (names.some(x => norm(x) === norm(t.label))) fail(`transpose: "${t.label}" is also a value of ${columns[bi].label}`);
  const keep = t.rows != null ? listOf(t.rows).map(at) : columns.map((c, i) => i).filter(i => i !== bi && columns[i].id !== 'grouped_by');
  const cols = [{ id: 'transposed_label', label: t.label.trim(), type: 'text' }, ...names.map((n, j) => ({ id: `transposed_${j + 1}`, label: n, type: keep.every(i => columns[i].type === 'number') ? 'number' : 'text' }))];
  const all = [...new Set(refs.flat())];   // each feature row is about every record of the rows it reads
  return { columns: cols, out: keep.map(i => [columns[i].label, ...out.map(r => r[i] ?? '')]), refs: keep.map(() => all) };
}
function pivotRows(columns, out, refs, pivot) {
  const p = typeof pivot === 'string' ? { on: pivot } : pivot || {}, at = ref => {
    const i = columns.findIndex(c => norm(c.label) === norm(ref) || norm(c.id) === norm(ref));
    if (i < 0) fail(`Pivot "${ref}": not a column of the result. Result columns: ${columns.map(c => c.label).join(', ')}`);
    return i;
  };
  if (!p.on) fail('pivot needs on: the column whose values become columns, and values: the columns they hold');
  const on = at(p.on), vals = listOf(p.values).map(at), valsOf = vals.length ? vals : columns.map((_, i) => i).filter(i => i !== on).slice(-1);
  const keys = columns.map((_, i) => i).filter(i => i !== on && !valsOf.includes(i));
  const levels = [], rowsBy = new Map();
  out.forEach((r, k) => {
    const lv = text(r[on]); if (!levels.includes(lv)) levels.push(lv);
    const id = JSON.stringify(keys.map(i => norm(text(r[i]))));
    if (!rowsBy.has(id)) rowsBy.set(id, { key: keys.map(i => r[i]), cells: new Map(), refs: new Set() });
    const e = rowsBy.get(id);
    if (e.cells.has(lv)) fail(`Pivot: two rows for ${keys.map(i => text(r[i])).join(', ') || 'the result'} at ${p.on} ${lv}; filter, group or use first before the pivot`);
    e.cells.set(lv, valsOf.map(i => r[i])); for (const x of refs[k] || []) e.refs.add(x);
  });
  const cols = [...keys.map(i => columns[i]), ...levels.flatMap(lv => valsOf.map(i => ({ id: `p${levels.indexOf(lv)}_${columns[i].id}`, label: `${lv} ${columns[i].label}`.trim(), type: columns[i].type })))];
  const rows = [...rowsBy.values()];
  return { columns: cols, out: rows.map(e => [...e.key, ...levels.flatMap(lv => e.cells.get(lv) || valsOf.map(() => ''))]), refs: rows.map(e => [...e.refs]) };
}
// pooled_sd(SD, n): the SD pooled within groups, sqrt(Σ(n − 1)SD² / Σ(n − 1)), over the rows with both (as lib/change-synthesis.mjs referenceSds)
function pairOf(a, colOf) {
  const parts = splitTop(String(a.col || ''), ',').map(x => x.trim()).filter(Boolean);
  if (parts.length !== 2) fail('pooled_sd needs two columns: pooled_sd(SD column, n column)');
  return { c: colOf(parts[0]), c2: colOf(parts[1]) };
}
function pooledSd(pairs) {
  let num = 0, den = 0;
  for (const [sd0, n0] of pairs) { const sd = toNumber(sd0), n = toNumber(n0); if (sd != null && n != null && n > 1) { num += (n - 1) * sd * sd; den += n - 1; } }
  return den > 0 ? Math.sqrt(num / den) : null;
}
// at: the project as it was at a commit (its id or the start of it) or at the end of a date (YYYY-MM-DD), read from the folder's history by
// lib/as-of.mjs, which registers itself on first use; the query runs on that state
let asOfProvider = null;
/** Registers what gives the project at a commit: fn(s, at) answers the state, or null while it is being read. */
export const registerAsOf = fn => { asOfProvider = fn; };
// the project at a point, held for the queries run on one state: a call made once reads every `at` of a query and its joins first (lib/as-of.mjs readyAsOf)
const held = new WeakMap();
// held two minutes, the length of a render, so a long-lived process (the MCP server) does not keep old states; readyAsOf holds them again
const HOLD_MS = 120_000;
export const holdAsOf = (s, at, state) => {
  if (!held.has(s)) held.set(s, new Map());
  const m = held.get(s), key = String(at), mark = {};
  m.set(key, state); m.set(`${key}\u0000mark`, mark);
  const t = setTimeout(() => { if (m.get(`${key}\u0000mark`) === mark) { m.delete(key); m.delete(`${key}\u0000mark`); } }, HOLD_MS); t.unref?.();
};
function asOfState(s, at) {
  const h = held.get(s)?.get(String(at));
  if (h) return h;
  if (!asOfProvider) { import('./as-of.mjs').catch(() => {}); fail(`The project as of "${at}" is being read from its history: ask again in a moment`); }
  const st = asOfProvider(s, at);
  if (!st) fail(`The project as of "${at}" is being read from its history: ask again in a moment`);
  return st;
}
function defaultSelect(from, src) {
  if (from === 'link_issues') return ['Source ID', 'Target reference', 'Relation', 'Issue'];
  if (from === 'studies' || from === 'records' || from === 'arms') {
    const own = src.cols.filter(c => c.table === src.table.id).slice(0, 6).map(c => c.id);
    return ['label', 'year', ...(from === 'arms' ? ['arm_label'] : []), ...own];
  }
  return src.cols.slice(0, 8).map(c => c.id);
}

// ---- describing the data ---------------------------------------------------------------
/**
 * What there is to query: sources, the tables and their columns (with fill,
 * distinct values, examples and how many read as numbers), built-in record
 * columns and collections. What a model reads before writing a query, so it
 * names columns that exist.
 */
export function describeData(s, { template = null, examples = 3 } = {}) {
  const inc = includedStudies(s), all = s.papers || [];
  const tables = template == null ? tablesOf(s) : [tableFor(s, template)];
  const describeTable = t => {
    const cols = tableColumns(s, t).flatMap(c => [c, ...(c.derived ? c.derived() : [])]).map(c => {
      // a derived column (a list's level count, `#n`) has no stored cell: its values are what it computes
      const vals = (c.raw ? inc.map(p => c.raw({ p, arm: null })).filter(Boolean).map(valueText) : inc.map(p => c.get({ p, arm: null })).map(v => (v == null ? null : String(v))))
        .filter(x => x != null && x !== '');
      const numbers = vals.filter(v => toNumber(v) != null).length, distinct = new Set(vals.map(norm)).size;
      const ex = [...new Map(vals.map(v => [norm(v), v])).values()].slice(0, examples).map(v => v.replace(/\s+/g, ' ').slice(0, 60));
      return { id: c.id, label: c.label, type: c.type, filled: vals.length, distinct, numeric: numbers, examples: ex };
    }).filter(c => c.filled > 0 || t.id !== 'default');
    const armStudies = inc.filter(p => armsFor(s, t, p).length > 1).length;
    return { id: t.id, name: t.name, columns: cols, studies_with_arms: armStudies };
  };
  return {
    sources: SOURCES,
    counts: { records: all.length, included: inc.length, values: cellCountOf(s), collections: (s.collections || []).length, outputs: (s.outputs || []).length },
    default_template: tableFor(s, null).name,
    tables: tables.map(describeTable),
    record_columns: recordColumns(s).map(c => c.label),
    collections: (s.collections || []).map(c => ({ name: c.name, members: (c.members || []).length, included: (c.members || []).filter(m => inc.some(p => p.id === m)).length, ...(c.parent ? { parent: (s.collections || []).find(x => x.id === c.parent)?.name || c.parent } : {}) })),
    syntax: QUERY_SYNTAX,
  };
}

/** A result as a tab-separated block, capped, for tools that answer in text. */
export function resultText(r, { maxChars = 12000, cell = 160 } = {}) {
  const clean = v => text(shownNumber(v)).replace(/[\t\n\r]+/g, ' ').slice(0, cell);
  const lines = [r.columns.map(c => c.label).join('\t')];
  let used = lines[0].length, shown = 0;
  for (const row of r.rows) { const l = row.map(clean).join('\t'); if (used + l.length + 1 > maxChars) break; lines.push(l); used += l.length + 1; shown++; }
  const more = r.offset + shown < r.total ? ` | next_offset ${r.offset + shown}` : '';
  return `${r.total} row${r.total === 1 ? '' : 's'}${shown ? ` | showing ${r.offset + 1}-${r.offset + shown}` : r.total ? ` | none shown from offset ${r.offset}` : ''}${more}${r.notes.length ? `\nnotes: ${r.notes.join(' | ')}` : ''}\n${lines.join('\n')}`;
}

// a GRADE outcome's population (lib/sof.mjs gradeCounts): its rows and the distinct records they come from, counted from the data
registerPopulationCounter((s, pop) => {
  const r = runQuery(s, { from: pop.from || 'patients', ...(pop.where ? { where: pop.where } : {}), aggregate: ['count', 'count_distinct(Record ID)'] }, { all: true });
  const [participants, studies] = r.rows[0] || [];
  return participants == null ? null : { participants, studies };
});
