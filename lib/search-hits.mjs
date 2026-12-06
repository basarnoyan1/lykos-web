// Records and the searches that found them (data structure design of 5 Dec 2026, build step 6: "Hits: each record names the searches
// that returned it; scenarios fold in; yields and PRISMA counts computed"; acceptance "computed yields equal the typed ones, or each
// difference is listed with its cause"). Notes: docs/Search_Hits.md.
//
// A hit is one record as one search returned it: { search, record, how }. It is read from what the project holds, never from a database
// name alone (a plain "PubMed" is noted by retired runs too, prisma-counts.mjs flowArms):
//   list    the run's export list (run.heldRecords.ids, change-file set_run_records)
//   run     the record's searchRun is the run's time (search-import.mjs), and that time names one run, or one run of the record's database
//   file    the record's importFile is the run's file, and that file names one run, or one run of the record's database
//   merged  a duplicate merged into the record was a hit of the run (lib/dedup.mjs merge log)
// Scenario runs and records (s.scenarioSearches, s.scenarioPapers) fold in: one id space (scenario-runs.mjs). Pure; nothing is written.
import { allRuns, allPapers, runId } from './scenario-runs.mjs';
import { flowArms, runName, recordSources, sourceName, derive } from './prisma-counts.mjs';
import { runLabel } from './search-runs.mjs';
import { lib_record_role$isReference as isReference } from "../boot.mjs";
import { ipdCountRows } from './prisma-ipd.mjs';

const base = f => String(f || '').split(/[\\/]/).pop().toLowerCase();
const list = v => (Array.isArray(v) ? v : []);
const num = v => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));

/** Every hit of the project: [{ search, record, how }], each pair once (the first way found, in the order list, run, file, merged). */
export function hitsOf(s) {
  const runs = allRuns(s), ids = runs.map(r => runId(r, s));
  const byAt = new Map(), byFile = new Map();
  runs.forEach((r, i) => {
    if (r?.at) byAt.set(r.at, [...(byAt.get(r.at) || []), i]);
    if (r?.file) byFile.set(base(r.file), [...(byFile.get(base(r.file)) || []), i]);
  });
  // several runs share a time (a day's log_search at 12:00) or a file (one table of yields): the record's own database decides, else none
  const pick = (cands, p) => {
    if (!cands?.length) return null;
    if (cands.length === 1) return cands[0];
    const names = new Set(recordSources(p).map(sourceName));
    const same = cands.filter(i => names.has(runName(runs[i])));
    return same.length === 1 ? same[0] : null;
  };
  const out = [], seen = new Set();
  const add = (i, record, how) => { const k = `${ids[i]}\n${record}`; if (!seen.has(k)) { seen.add(k); out.push({ search: ids[i], record, how }); } };
  runs.forEach((r, i) => { for (const id of list(r?.heldRecords?.ids)) add(i, id, 'list'); });
  const viaRecord = (p, keep, how) => {
    const a = p.searchRun ? pick(byAt.get(p.searchRun), p) : null;
    if (a != null) add(a, keep, how || 'run');
    const f = p.importFile ? pick(byFile.get(base(p.importFile)), p) : null;
    if (f != null) add(f, keep, how || 'file');
  };
  const papers = allPapers(s);
  for (const p of papers) if (p?.id) viaRecord(p, p.id);
  for (const m of [...list(s?.merged), ...list(s?.scenarioMerged)]) if (m?.dup && m.keepId) viaRecord(m.dup, m.keepId, 'merged');
  return out;
}

/** The searches that returned one record: [{ search, how }]. */
export const searchesOf = (s, recordId, hits = hitsOf(s)) => hits.filter(h => h.record === recordId).map(({ search, how }) => ({ search, how }));

/**
 * Each search's typed yield beside the records that name it (design step 6's acceptance). [{ id, label, review, scenario, inFlow, typed,
 * hits, verdict: 'equal' | 'differs' | 'typed only', cause }]. `typed` is retrieved plus what the file had removed before import
 * (deduplicatedBefore), as prisma-counts.mjs identification counts a run; `hits` counts distinct held records.
 */
export function yieldsOf(s, hits = hitsOf(s)) {
  const counted = new Set(flowArms(s).runs), per = new Map();
  for (const h of hits) per.set(h.search, (per.get(h.search) || new Set()).add(h.record));
  const sources = importSources(s);
  return allRuns(s).map(r => {
    const id = runId(r, s), n = per.get(id)?.size || 0, retrieved = num(r.retrieved), typed = retrieved == null ? null : retrieved + (num(r.deduplicatedBefore) || 0);
    const row = { id, label: r.name ? `${runLabel(r)} (${r.name})` : runLabel(r), date: String(r.date || r.at || '').slice(0, 10), review: r.review || '', scenario: r.scenario || '',
      inFlow: counted.has(r), typed, hits: n };
    if (typed != null && n === typed) return { ...row, verdict: 'equal', cause: '' };
    if (!n) return { ...row, verdict: 'typed only', cause: noHitCause(r, sources) };
    if (typed == null) return { ...row, verdict: 'differs', cause: 'no yield typed; the records give it' };
    const h = r.heldRecords;
    if (h && num(h.n) != null) {
      const lost = num(h.n) - (num(h.matched) ?? num(h.n));
      return { ...row, verdict: 'differs', cause: `the export ${base(h.file)} holds ${h.n}${lost ? `, ${lost} not matched to a record` : ''}; ${n} held records (duplicates within the export, or across runs, merged into one)` };
    }
    return { ...row, verdict: 'differs', cause: `${n} records name the run against ${typed} typed: the import kept ${n < typed ? 'fewer (duplicates merged, or records removed)' : 'more'}` };
  });
}

// where the library's records came from, for the cause of a run no record names: "IPD_master_list_basar_v5.xlsx 251, …"
function importSources(s) {
  const by = new Map();
  for (const p of allPapers(s)) if (p && !isReference(p)) { const k = p.importFile ? base(p.importFile) : (p.source || 'added by hand'); by.set(k, (by.get(k) || 0) + 1); }
  return [...by].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ');
}
function noHitCause(r, sources) {
  if (num(r.retrieved) === 0) return 'the search returned nothing';
  const how = r.file ? `its yield was read from ${base(r.file)}` : 'its yield was typed';
  return `no held record names this search: its export was not imported (${how}); the library's records came from ${sources || 'nowhere'}`;
}

/** The records nothing links to a search, by why: { linked, byNameOnly, unlinked } (references left out: they are no search's). */
export function recordLinks(s, hits = hitsOf(s)) {
  const named = new Set(hits.map(h => h.record));
  const out = { linked: 0, byNameOnly: 0, unlinked: 0, references: 0 };
  for (const p of allPapers(s)) {
    if (!p?.id) continue;
    if (isReference(p)) out.references++;
    else if (named.has(p.id)) out.linked++;
    else if (recordSources(p).length) out.byNameOnly++;
    else out.unlinked++;
  }
  return out;
}

/**
 * Each PRISMA count the main flow shows, by where it comes from: [{ key, value, from: 'records' | 'typed', cause }]. Identification
 * counts come from records only when every counted run of the flow is 'equal' in yieldsOf; the screening, retrieval, eligibility and
 * included counts are decisions on records (prisma-counts.mjs derive); a count entered by hand (s.prisma, a review's own prisma, the
 * PRISMA-IPD hand fields) is typed.
 */
export function prismaSources(s, yields = yieldsOf(s)) {
  const d = derive(s), flow = yields.filter(y => y.inFlow), ident = flow.every(y => y.verdict === 'equal');   // no counted run: derive counts the library itself
  const IDENT = new Set(['database_results', 'database_specific_results', 'register_results', 'register_specific_results']);
  const rows = Object.entries(d).map(([key, value]) => {
    if (IDENT.has(key)) return ident ? { key, value, from: 'records', cause: '' }
      : { key, value, from: 'typed', cause: `the yields of ${flow.filter(y => y.verdict !== 'equal').map(y => y.label).join(', ')} are typed: ${[...new Set(flow.filter(y => y.verdict !== 'equal').map(y => y.cause))].join('; ')}` };
    if (key === 'duplicates') return { key, value, from: 'records', cause: 'the merge log (records merged into another)' };
    return { key, value, from: 'records', cause: '' };
  });
  for (const [key, value] of Object.entries(s?.prisma || {})) rows.push({ key, value, from: 'typed', cause: 'entered by hand over the derived count (s.prisma)' });
  for (const r of list(s?.reviews)) for (const [key, value] of Object.entries(r?.prisma || {}))
    rows.push({ key: `${r.id}:${key}`, value, from: 'typed', cause: `review ${r.name || r.id} keeps its records by hand (records: ${r.records || 'library'})` });
  // the PRISMA-IPD diagram's counts as its own rows say (prisma-ipd.mjs ipdCountRows: Project or Entered); its studies identified through
  // databases are the counted runs' typed yields
  if (s?.prismaIpd || list(s?.reviews).some(r => r?.template === 'prisma-ipd')) for (const r of ipdCountRows(s)) {
    const key = `ipd:${r.id}`;
    if (r.source === 'Entered') rows.push({ key, value: r.count, from: 'typed', cause: r.explanation || 'entered by hand' });
    else if (r.id === 'identified_db') rows.push({ key, value: r.count, from: ident ? 'records' : 'typed', cause: ident ? '' : 'the sum of the counted runs\' typed yields (above)' });
    else rows.push({ key, value: r.count, from: 'records', cause: '' });
  }
  return rows;
}
