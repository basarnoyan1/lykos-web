// The Summary page's report parts (plan §4.15j, "A complete summary", 18 Nov 2026): what a co-author needs beside the studies, the tables and
// the manuscript to read the review as PRISMA 2020 and PRISMA-S ask, computed at export from the app's own modules. Every part is data the
// viewer draws (viewer/results-report-view.mjs), never HTML, and a whitelist: no reviewer's or author's name but the paper's own authors, no
// e-mail address, path, note, chat, prompt or model text; records the review did not include are counts by reason only (the owner, 17 Nov
// 2026: "Leave them out").
import { checksOf, reconciledOf } from './person-checks.mjs';
import { lib_cells$studyChecks as studyChecks, lib_cells$checkedStudiesOf as checkedStudiesOf } from "../boot.mjs";
import { currentSpec } from './output-spec.mjs';
import { versionRows } from './protocol-changes.mjs';
import { statements } from './declarations.mjs';
import { compile as compileStrategy, identifiedText } from './prisma-s.mjs';
import { changeInputs } from './change-records.mjs';
import { unmatchedExclusions } from './change-rows.mjs';
import { reviewsOf, scoped } from './reviews.mjs';

const str = v => (v == null ? '' : String(v));
/** A check's verdict and its settled decision, as one letter each: the page holds one a value (16,527 on Sham). */
export const VERDICT = { agree: 'a', disagree: 'd', 'not-in-paper': 'n' };
export const SETTLED = { confirmed: 'c', kept: 'k', derived: 'd', 'not-in-paper': 'n', figure: 'f' };
const QUOTE_MAX = 240;

/**
 * A quote cut to its sentence: the sentence that holds the recorded value (else the first), at most QUOTE_MAX characters. The page carries
 * a sentence, not the passage the check read.
 */
export function quoteSentence(quote, recorded = '') {
  const q = str(quote).replace(/\s+/g, ' ').trim();
  if (q.length <= QUOTE_MAX) return q;
  const parts = q.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g) || [q], want = str(recorded).trim().toLowerCase();
  const hit = (want && parts.find(p => p.toLowerCase().includes(want))) || parts[0];
  const t = hit.trim();
  return t.length > QUOTE_MAX ? `${t.slice(0, QUOTE_MAX - 1)}…` : t;
}

/**
 * Whether a value's field feeds an analysis, a table or a figure: an outcome statistic or an arm's n of the table the change synthesis reads
 * (`synthesis.change.rows.table`), or a column a saved output the page keeps names in its definition. Decided by field, not by value.
 */
export function feedsOf(s, outputs = []) {
  const table = s.synthesis?.change?.rows?.table || '';
  const kept = new Set(outputs.map(o => o.id));
  const specs = (s.outputs || []).filter(o => kept.has(o.id)).map(o => JSON.stringify(currentSpec(o)?.query || {})).join('\n');
  const memo = new Map();
  return (tpl, col) => {
    const bare = str(col).replace(/[~@].*$/, ''), k = `${tpl}\u0000${bare}`;
    if (!memo.has(k)) memo.set(k, (!!table && tpl === table && /^(?:out_|arm_n$)/.test(bare)) || (bare.length > 2 && new RegExp(`(?<![A-Za-z0-9_])${bare.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9_])`).test(specs)));
    return memo.get(k);
  };
}

/**
 * Each included value's check, from the review's checks against the papers (`valueChecks`) and a person's check (`verification.checks`):
 * a row's `c` is [verdict, page, settled, person, quote] (the letters above; page '' when the check names none; person 1 when a person checked
 * it, by the item's checks or its reconciliation, never who; quote 1 in the page, 0 in the app only, '' none). The quote, cut to its sentence, goes to `quotes` (the page's own part, read when
 * a value's source opens) only for a value whose field feeds an analysis, a table or a figure; the rest are counted. The check's model, its
 * reasoning (`why`), who settled it and every path stay out. `studies` are the page's studies (their rows' `field` is the value key's field);
 * mutated in place. Answers (a promise of) { quotes: { [studyId]: { [field]: quote } }, counts }.
 */
export async function valueSources(s, studies, { feeds = () => false, slice = 25 } = {}) {
  const quotes = {};
  const counts = { total: 0, checked: 0, person: 0, quoted: 0, unquoted: 0 };
  // a study at a time, the thread given back between slices (Sham's 116 studies took about 400 ms in one task, 29 Nov 2026)
  let t = performance.now();
  const checkedStudy = new Set(checkedStudiesOf(s));
  for (const st of studies) {
    if (performance.now() - t >= slice) { await new Promise(r => setTimeout(r, 0)); t = performance.now(); }
    const at = checkedStudy.has(st.id) ? studyChecks(s, st.id) : null, tpl = at?.run?.template || '';
    for (const g of st.values) for (const r of g.rows) {
      counts.total++;
      const field = str(r.field), dot = field.indexOf('.'), t = dot > 0 ? field.slice(0, dot) : '', col = dot > 0 ? field.slice(dot + 1) : field;
      const c = at && (!tpl || tpl === t || !t) ? at.fields?.[col] : null;
      const key = `${st.id}:${field}`, person = Object.keys(checksOf(s, `value:${key}`)).length > 0 || !!reconciledOf(s, `value:${key}`);
      if (!c && !person) continue;
      const page = c?.settled?.page ?? c?.page ?? '';
      r.c = [VERDICT[c?.verdict] || '', Number.isFinite(Number(page)) && page !== '' ? Number(page) : '', SETTLED[c?.settled?.decision] || '', person ? 1 : 0];
      if (c) counts.checked++;
      if (person) counts.person++;
      const q = quoteSentence(c?.settled?.quote || c?.quote || '', c?.recorded || r.text);
      if (!q) { r.c.push(''); continue; }
      if (feeds(t || 'default', col)) { (quotes[st.id] ||= {})[field] = q; counts.quoted++; r.c.push(1); } else { counts.unquoted++; r.c.push(0); }
    }
  }
  return { quotes, counts };
}


// ---- Protocol amendments (PRISMA 24c) ------------------------------------------------------------------------------------------------
/** The protocol's fields the page publishes (lib/results-page.mjs protocolOf): the question, its frame and the criteria; never an
 *  amendment's note (a working log that names people, chats and files), an author, a scenario or another field. */
const PUBLISHED = /^(?:title|pico\.(?:population|intervention|comparator|outcome|design|language)|criterion\.[A-Za-z]{1,3}\d+[a-z]?)$/;
/** Each accepted protocol version after the first that changed a published field: { v, at (its day), rows: [{ label, op, before, after }] }.
 *  Who proposed or accepted it, its note and its change file stay out; a version that changed only the working log is counted. */
export function amendmentsOf(s) {
  const versions = Array.isArray(s.protocolVersions) ? s.protocolVersions : [];
  const list = [];
  let other = 0;
  for (const x of versions.slice(1)) {
    const rows = versionRows(versions, x.v).filter(r => PUBLISHED.test(r.key)).map(r => ({ label: r.label, op: r.op, before: str(r.before), after: str(r.after) }));
    if (rows.length) list.push({ v: Number(x.v) || 0, at: str(x.at).slice(0, 10), rows }); else other++;
  }
  return { versions: versions.length, list, other };
}

// ---- Registration and declarations (PRISMA 24a, 25-27; CRediT) -----------------------------------------------------------------------
/** The paper's statements as the manuscript prints them (lib/declarations.mjs statements), each named; an empty one says so in the viewer.
 *  The acknowledgements (they name people outside the author list) and the ICMJE forms stay out. */
export function declarationsOf(s) {
  const authors = (Array.isArray(s.paper?.authors) ? s.paper.authors : []).filter(a => a && !a.placeholder);
  let st = {};
  try { st = statements(s.declarations || {}, authors) || {}; } catch { /* no statements: each is Not stated */ }
  const reg = str(s.paper?.registration).trim() || str(s.declarations?.trialRegistration).trim();
  // CRediT roles, drawn only when some are filled: an author's own `roles`, or the older name-keyed `declarations.contributions`
  const filled = authors.some(a => Array.isArray(a.roles) && a.roles.length) || Object.values(s.declarations?.contributions || {}).some(r => Array.isArray(r) && r.length);
  const roles = filled ? str(st.contributions).trim() : '';
  // a statement still the manuscript's placeholder ("[Funding: name each funder …]") is not stated
  const said = v => { const x = str(v).trim(); return /^(?:\[[^\]]*\]\s*)+$/.test(x) ? '' : x.replace(/\[[^\]]*\]/g, 'not stated'); };
  return { registration: said(reg), funding: said(st.funding), conflicts: said(st.conflicts), data: said(st.dataAvailability), contributions: said(roles) };
}

// ---- Methods as run, and each analysis' result --------------------------------------------------------------------------------------
/** The change synthesis' plan as it ran (`synthesis.change`), and each pooled result as the Syntheses page lists it (lib/change-list-items.mjs):
 *  its code, title, k, estimate with interval, prediction interval and the model's own lines (I², τ² and the like). `list` is the made list. */
export function methodsOf(s, list = []) {
  const c = s.synthesis?.change;
  if (!c) return null;
  const boot = c.resampling?.bootstrap || {};
  const plan = [['Assumed correlation, baseline to end', c.assumedR ?? 0.5], ['Fewest trials pooled', c.minTrials ?? 3],
    ['Resampling seed', boot.seed ?? ''], ['Grouped by', str(c.by)]].map(([k, v]) => [k, v === '' || v == null ? '' : String(v)]);
  // permutation tests seeded by a declared name in place of their own (resampling.seeds): listed only when there are any
  const seeds = Object.entries(c.resampling?.seeds || {}).filter(([, v]) => typeof v === 'string' && v);
  if (seeds.length) plan.push(['Permutation seeds declared', seeds.map(([t, v]) => `${t}: ${v}`).join('; ')]);
  // an exclusion that names no measured outcome and arm excluded nothing: it is not a step of the Methods (the Syntheses page flags it)
  const none = new Set(c.rowExclusions?.length ? unmatchedExclusions(c.rowExclusions, changeInputs(s)?.rows?.arms) : []);
  for (const r of (c.rowExclusions || []).filter(x => !none.has(x))) {
    plan.push(['Excluded outcome and arm', [r.paperId, r.entryId, r.armId].join(' / ') + '. ' + r.reason + ' Source: ' + r.source]);
  }
  const analyses = (list || []).flatMap(g => (g.items || []).map(i => ({ group: str(g.group), code: str(i.code), title: str(i.title), k: i.k ?? null,
    estimate: str(i.estimate), pi: str(i.pi), details: (i.details || []).filter(d => Array.isArray(d)).map(([a, b]) => [str(a), str(b)]) })));
  return { plan, analyses };
}

// ---- The rest of PRISMA-S -----------------------------------------------------------------------------------------------------------
/** What PRISMA-S asks beside the strategies: the citation searches, the records each source counted, the duplicates removed, the rule for
 *  records identified and the strategy's facts (last search, limits, peer review, other sources, deduplication); never the records. */
export function prismaSOf(s) {
  return reviewsOf(s).map(r => {
    const rep = compileStrategy(scoped(s, r.id)), m = rep.meta || {};
    return { citation: (rep.citation || []).map(c => ({ date: str(c.date).slice(0, 10), direction: str(c.direction), seeds: c.seeds ?? null, retrieved: c.retrieved ?? null, fresh: c.fresh ?? null })),
      counted: (rep.counted || []).map(c => ({ source: str(c.source), kind: str(c.kind), records: c.records ?? null, runs: c.runs ?? null, retrieved: c.retrieved ?? null })),
      duplicates: rep.duplicates ?? null, identified: rep.identified ?? null, rule: identifiedText(rep),
      facts: { lastSearched: str(m.lastSearched), limits: str(m.limits), press: !!m.press, otherSources: str(m.otherSources), dedup: str(m.dedup) } };
  });
}

// ---- The PRISMA 2020 checklist, with where this page shows each item (item 7) -----------------------------------------------------------
/** Where in this page an artefact the checklist vouches by lives (lib/checklist.mjs supported names the artefact). */
const WHERE = [[/protocol|amendment/i, 'Protocol'], [/search|prisma-s/i, 'Searches'], [/flow|screening|excluded/i, 'Overview'], [/extraction|value/i, 'Studies'],
  [/grade|summary of findings|risk of bias/i, 'Tables and figures'], [/registration|declaration/i, 'Protocol']];
/** The checklist the review reports by, each item with its state in the app and what vouches for it here. PRISMA 2020 when none was chosen
 *  (`fallback` says so). Items: [id, section, state ('done' | 'na' | ''), artefact, page part]. The item text is the checklist's own. */
export async function checklistPart(s) {
  const C = await import('./checklist.mjs');
  const list = C.checklistOf(s), states = C.checklistStates(s), vouched = C.supported(s);
  return { name: str(list.name), fallback: !s.checklistChoice, items: list.items.map(([id, section, text]) => {
    const by = str(vouched[id]);
    return [str(id), str(section), str(text), str(states[id]?.state ?? states[id] ?? ''), by, by ? (WHERE.find(([re]) => re.test(by))?.[1] || '') : ''];
  }) };
}

// ---- Study-level data for R or Stata (item 8) -----------------------------------------------------------------------------------------
/** The change synthesis' rows the page offers as a CSV (lib/change-records.mjs outcomeRowTable): a row per study, outcome and arm, with
 *  the inputs metafor's escalc(measure = "SMCR") takes and the SMCR it gave. The record id, the paper's own text fields and flags stay out. */
const DATA_COLS = ['trial', 'arm', 'arm_role', 'indication_class', 'design', 'outcome_slot', 'instrument', 'direction', 'timepoint_weeks', 'baseline_mean', 'baseline_sd', 'baseline_n',
  'end_mean', 'end_sd', 'end_n', 'change_used', 'change_sd', 'n', 'r_prim', 'r_source', 'yi', 'vi', 'standing'];
const csvCell = v => { const t = v == null ? '' : typeof v === 'number' ? String(v) : String(v).replace(/^[=+\-@\t\r]/, "'$&"); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
export async function dataPart(s, included = null) {
  const out = [];
  if (s.synthesis?.change) {
    const { outcomeRowTable } = await import('./change-records.mjs');
    const rows = (outcomeRowTable(s).rows || []).filter(r => !included || included.has(r.paper_id));   // the included studies' arms only
    if (rows.length) out.push({ name: 'Sham and active arms, change from baseline', rows: rows.length, file: 'arms.csv',
      csv: `${DATA_COLS.join(',')}\n${rows.map(r => DATA_COLS.map(c => csvCell(r[c])).join(',')).join('\n')}\n` });
  }
  const { dataTables } = await import('./data-export.mjs');
  for (const t of dataTables(s, 'r')) out.push({ name: t.outcome, rows: t.rows, file: `${str(t.id).replace(/[^\w-]+/g, '-') || 'outcome'}.csv`, csv: t.csv });
  return out;
}

// ---- Process and agreement, as counts (item 9) ----------------------------------------------------------------------------------------
/** How the review's decisions were made and checked, counted: the screening decisions and how many a model proposed, the verification
 *  lists (how many people, whether independent, items and how many were checked), and the risk-of-bias appraisals with whether a second
 *  reviewer took part. A kappa only where two people decided the same records. No one is named. */
export async function processPart(s) {
  const decided = Object.values(s.screening || {}).filter(x => x && x.decision);
  const v = s.verification || {}, checks = v.checks || {}, rec = v.reconciled || {};
  const lists = Object.values(v.lists || {}).map(l => {
    const items = Array.isArray(l.items) ? l.items.length : null;
    return { name: str(l.name), kind: str(l.kind), people: Array.isArray(l.people) ? l.people.length : 0, independent: !!l.independent, items, rate: l.rate ?? null };
  });
  let kappa = null;
  const dual = s.dual && typeof s.dual === 'object' ? s.dual : null;
  const pairs = dual ? Object.values(dual).filter(x => x && x.a && x.b) : [];
  if (pairs.length >= 10) try { const { cohenKappa } = await import('./stats-agreement.mjs'); const k = cohenKappa(pairs.map(x => str(x.a)), pairs.map(x => str(x.b))); kappa = { n: pairs.length, value: k.kappa ?? k.estimate ?? null }; } catch { /* not computed */ }
  const robs = Object.values(s.robReview?.records || {});
  return { screening: { decisions: decided.length, byModel: decided.filter(x => /model|ai|assist/i.test(str(x.via))).length, duplicate: pairs.length },
    kappa, lists, checked: Object.keys(checks).length, reconciled: Object.keys(rec).length,
    rob: { records: robs.length, second: !!s.robReview?.second } };
}

// ---- AI use, as the methods section states it (item 10) -------------------------------------------------------------------------------
export async function aiUsePart(s) { const { aiUseMethodsText } = await import('./ai-use.mjs'); return str(aiUseMethodsText(s)).replace(/\S+@\S+\.\w+/g, '[address]'); }

// ---- The number check's totals (item 12) ------------------------------------------------------------------------------------------------
export async function numberCheckPart(s) {
  const { numberCheckEntry } = await import('./number-check.mjs');
  const nc = numberCheckEntry(s.externalOutputs?.manuscript);
  if (!nc) return null;
  const c = nc.structured?.counts || {};
  return { checked: nc.checked, unmatched: nc.unmatched, date: str(nc.date).slice(0, 10), matched: c.matched ?? null, ambiguous: c.ambiguous ?? null, unplaced: c.unplaced ?? null };
}

// ---- Records the review did not include, as counts by reason (item 13) -----------------------------------------------------------------
/** The tables the page leaves out because they list records the review did not include (excluded at full text, awaiting classification):
 *  each as its title, its row count and its rows counted by their reason or status column. No record. */
export function leftOutCounts(models) {
  return models.map(({ title, model }) => {
    const cols = model?.result?.columns || [], rows = model?.result?.rows || [];
    const at = cols.findIndex(c => /reason|status|why|classification|criterion/i.test(`${c.id} ${c.label || ''}`));
    const by = new Map();
    if (at >= 0) for (const r of rows) { const k = str(Array.isArray(r) ? r[at] : '').trim() || 'Not stated'; by.set(k, (by.get(k) || 0) + 1); }
    // reasons only where they are categories: a column of a sentence per record would name the records in other words
    const kinds = [...by].sort((a, b) => b[1] - a[1]), categories = kinds.length <= Math.max(1, rows.length / 2) && kinds.every(([k]) => k.length <= 160);
    return { title: str(title), rows: rows.length, reasons: categories ? kinds : [] };
  });
}

// ---- Author data requests (item 14) ----------------------------------------------------------------------------------------------------
/** How many papers' authors were asked for data, for how many fields, and the first and last day: never to whom. */
export function authorRequestsPart(s) {
  const all = Object.values(s.authorRequests || {}).filter(r => r && typeof r === 'object');
  const days = all.flatMap(r => Object.values(r.fields || {}).map(d => str(d).slice(0, 10))).filter(Boolean).sort();
  return { papers: all.length, fields: days.length, first: days[0] || '', last: days.at(-1) || '' };
}

// ---- Each output against the manuscript's build (item 15) ------------------------------------------------------------------------------
/** Whether the definition this page drew an output from is the one the manuscript's build drew (`built`: the build's map of outputs,
 *  lykos-outputs.json): 'same' or 'changed' with both versions, or 'not built' when the manuscript's build holds no copy. The data are not
 *  compared here: the page draws from the project's data at export, and `node tools/lykos-reproduce.mjs` compares the built files. */
export function reproducePart(s, outputs, built = {}) {
  const ver = new Map((s.outputs || []).map(o => [o.id, Number(o.versions?.at(-1)?.n) || 1]));
  return Object.fromEntries(outputs.map(o => {
    const b = built[o.id], now = ver.get(o.id) ?? null;
    if (!b || b.specVersion == null) return [o.id, ['not built', now, null, '']];
    const was = Number(b.specVersion) || null;
    return [o.id, [was === now ? 'same' : 'changed', now, was, str(b.specAt).slice(0, 10)]];
  }));
}

// ---- Abbreviations (item 19) -----------------------------------------------------------------------------------------------------------
/** The statistical abbreviations the page's own text uses, spelled out. */
const TERMS = [['CI', 'Confidence interval'], ['PI', 'Prediction interval'], ['SMCR', 'Standardized mean change (raw-score standardization)'], ['SMD', 'Standardized mean difference'],
  ['SD', 'Standard deviation'], ['CR2', 'Cluster-robust variance estimator, small-sample corrected'], ['df', 'Degrees of freedom'], ['k', 'Number of trials or estimates pooled'],
  ['I²', 'Share of the variation between studies not due to chance'], ['τ²', 'Variance of the true effects between studies'], ['RoB 2', 'Cochrane risk-of-bias tool for randomized trials'],
  ['ROBINS-I', 'Risk of bias in non-randomized studies of interventions'], ['GRADE', 'Grading of Recommendations, Assessment, Development and Evaluation'],
  ['PRISMA', 'Preferred Reporting Items for Systematic reviews and Meta-Analyses'], ['PRISMA-S', 'PRISMA extension for reporting literature searches'], ['RR', 'Risk ratio'], ['OR', 'Odds ratio'],
  ['MD', 'Mean difference'], ['HR', 'Hazard ratio'], ['NR', 'Not reported']];
/** The abbreviations a reader meets in this page: the statistical terms its text uses, the analyses' codes, the scales' codes and the
 *  manuscript's own list (`listed`: [[abbreviation, meaning]] from its Abbreviations section). Sorted, each once. */
export function abbreviationsPart({ text = '', analyses = [], scales = [], listed = [] }) {
  const out = new Map();
  for (const [a, m] of listed) if (a && m) out.set(a, m);
  for (const [a, m] of TERMS) if (!out.has(a) && new RegExp(`(?<![\\p{L}\\d])${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'u').test(text)) out.set(a, m);
  for (const x of analyses) if (x.code && x.title && x.code !== x.title && !out.has(x.code)) out.set(x.code, x.title);
  for (const x of scales) if (x.code && x.name && x.code !== x.name && !out.has(x.code)) out.set(x.code, x.name);
  return [...out].sort((a, b) => a[0].localeCompare(b[0], 'en', { sensitivity: 'base' }));
}
/** The manuscript's Abbreviations section, as pairs: each paragraph or line under a heading "Abbreviations" until the next heading,
 *  read as "ABBR, meaning", "ABBR: meaning", "ABBR = meaning" or "ABBR – meaning", or a semicolon-separated run of those. */
export function listedAbbreviations(blocks = []) {
  const at = blocks.findIndex(b => /^(?:list of )?abbreviations?$/i.test(str(b.text).trim()));
  if (at < 0) return [];
  const out = [];
  for (const b of blocks.slice(at + 1)) {
    const t = str(b.text).trim();
    if (!t) continue;
    if (/^h\d|heading/i.test(str(b.type || b.style)) || (t.length < 60 && !/[,:;=–-]/.test(t))) break;
    for (const part of t.split(/\s*;\s*/)) { const m = /^([^\s,:=–-][^,:=–]{0,24}?)\s*(?:,|:|=|–|-)\s*(.+)$/.exec(part.trim()); if (m) out.push([m[1].trim(), m[2].trim().replace(/[.;]$/, '')]); }
    if (out.length > 200) break;
  }
  return out;
}
