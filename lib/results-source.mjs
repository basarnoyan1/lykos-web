// The query source `results` (docs/Datasets_as_queries_2026-11.md, part 2; work queue row 67): one row per result of an analysis run, in
// the shape of lib/result-rows.mjs, so a table of a run is a saved query (lib/output-spec.mjs) and not a dataset holding a copy.
//   run: 'current' (the default)  the change synthesis on the record now, as a run made now would hold it (lib/analysis-run.mjs
//                                  outputsOfTable over lib/change-records.mjs synthesisTable: made by the worker off the page's thread and
//                                  kept by the inputs' hash, lib/change-run.mjs). Nothing is stored and nothing waits to be run again: a
//                                  changed cell is a new set of inputs, and the next read is the analysis of the record as it is
//   run: 'registered' or a run id  the rows a run kept in the store (section analysisRuns, read on demand; change op put_run), with
//                                  "Data changed since": yes when the inputs now hash otherwise than the run's (by content, not by time)
// Loaded on first use (lib/project-query.mjs LAZY), so the startup graph does not carry it.
import { registerSource, QueryError } from './project-query.mjs';
import { STATS, TEXT_LABELS, LABELS, rowsOfOutputs, runNamed } from './result-rows.mjs';
import { synthesisTable, synthesisMembersAt, changeInputs } from './change-records.mjs';
import { outputsOfTable } from './analysis-run.mjs';
import { hash } from './proof/hash.mjs';
import { changeRowMethod, changeRowsMethods } from './method-words.mjs';
import { store$sectionLoaded as sectionLoaded, store$need as need, store$get as liveState } from "../boot.mjs";
import { savedAnalyses, isStale } from './dataset-analysis-core.mjs';
import { SURVIVAL_STATS, slotSurvivalRows } from './survival-rows.mjs';
import { survivalInputStatus } from './survival-run.mjs';

// run "analyses": the rows every kept analysis with result rows gives, named by the analysis (its name, else its id)
const keptCache = new WeakMap();
function keptAnalysisRows(s) {
  const list = savedAnalyses(s), hit = keptCache.get(list);
  if (hit && hit.s === s && hit.sv === s.survival) return hit.rows;
  // the single saved survival slot first, as the analysis "survival" (read, never written; its stale test is survival-run's own)
  const slot = s.survival ? slotSurvivalRows(s.survival) : [], slotChanged = slot.length ? (survivalInputStatus(s) === 'current' ? 'no' : 'yes') : '';
  const slotMethod = slot.length ? String(s.survival.ext?.km?.confType ? `Kaplan–Meier (survival::survfit, conf.type = "${s.survival.ext.km.confType}"), log-rank (survdiff); R` : 'Kaplan–Meier; R') : '';
  const rows = [...slot.map(r => ({ ...r, id: `survival|${r.id}`, analysis: 'survival', set: 'survival', changed: slotChanged, method: slotMethod })), ...list.flatMap(a => {
    const rr = a.result?.resultRows;
    if (!Array.isArray(rr) || !rr.length) return [];
    const name = a.name || a.id, changed = isStale(a, s) ? 'yes' : 'no';
    return rr.map(r => ({ ...r, id: `${name}|${r.id}`, analysis: name, set: a.kind, changed, method: a.method || a.result?.method || '' }));
   })];
  keptCache.set(list, { s, sv: s.survival, rows });
  return rows;
}

// the rows made of the last syntheses table (by object: synthesisTable gives the same table for the same inputs)
let live = null;
function currentRows(table) {
  if (live?.table !== table) live = { table, rows: rowsOfOutputs(outputsOfTable(table.rows || []), { family: 'change' }).rows };
  return live.rows;
}
// The studies a kept run's row reads (lib/analysis-run.mjs unitsOf: "<trial index>~o1@arm1").
const keptRefs = run => r => (Array.isArray(r.reads) && Array.isArray(run.trials) ? [...new Set(r.reads.map(u => run.trials[parseInt(u, 10)]).filter(Boolean))] : null);
const nowHash = s => { const inputs = changeInputs(s); return inputs ? hash(String(inputs.key ?? '')) : null; };

function keptRuns(s) {
  // the open project's section left on disk (store.mjs ON_DEMAND): ask for it, never read the accessor before it is in
  if (s === liveState() && !sectionLoaded('analysisRuns')) { need('analysisRuns').catch(() => {}); throw new QueryError('The analysis runs are being read from the folder: ask again in a moment'); }
  let list;
  try { list = s.analysisRuns; } catch (e) {
    if (e?.notLoaded) throw new QueryError('The analysis runs are being read from the folder: ask again in a moment');
    throw e;
  }
  return Array.isArray(list) ? list : [];
}

const SKIP_TEXTS = new Set(['title', 'synthesis', 'note']);
// the two levels of a pairwise contrast (kind contrast, term "a − b"), as a matrix of the pairs reads them (lib/output-render.mjs
// matrixLayout; Sham etable-indication-pairwise, 25 Nov 2026): from the label compared, "a (5) vs b (6)", with each level's trials, else from
// the term; a kept run made before the columns existed reads the same
const pairCache = new WeakMap();
function pairOf(r) {
  if (!r || r.kind !== 'contrast') return null;
  if (pairCache.has(r)) return pairCache.get(r);
  const m = /^(.+) \((\d+)\) vs (.+) \((\d+)\)$/.exec(String(r.labels?.compared ?? '')), t = String(r.term ?? '').split(' \u2212 ');
  // without the label (a run kept before it), each level's trials from the counts "5/6"
  const k = /^(\d+)\/(\d+)$/.exec(String(r.texts?.counts ?? ''));
  const p = m ? { a: m[1], b: m[3], ka: Number(m[2]), kb: Number(m[4]) } : t.length === 2 ? { a: t[0].trim(), b: t[1].trim(), ka: k ? Number(k[1]) : null, kb: k ? Number(k[2]) : null } : null;
  pairCache.set(r, p);
  return p;
}
const named = (x, k) => (k == null ? x : `${x} (${k})`);
registerSource('results', (s, q, { simpleColumns }) => {
  const want = q.run == null || q.run === '' ? 'current' : String(q.run), plan = s.synthesis?.change || null;
  let rows, runId, changed, refOf = () => null;
  if (want === 'analyses') {
    // the result rows of the kept analyses of the datasets and the patient table (lib/survival-rows.mjs, family survival): each row's
    // analysis is the kept analysis's name or id, and "Data changed since" its stale test (by content, lib/dataset-analysis-core.mjs isStale)
    rows = keptAnalysisRows(s); runId = 'analyses'; changed = null;
  } else if (want === 'current') {
    const table = synthesisTable(s), membersAt = synthesisMembersAt(s, table);
    rows = currentRows(table); runId = 'current'; changed = 'no';
    refOf = r => membersAt(r.order);
  } else {
    const runs = keptRuns(s), run = runNamed(runs, want);
    if (!run) throw new QueryError(runs.length ? `No run "${want}". Runs: current, registered, ${runs.map(r => `${r.id} (${r.status})`).join(', ')}`
      : 'No analysis run is kept in the store yet: register one (tools/lykos-register.mjs analysis), or ask for run current');
    rows = run.rows || []; runId = run.id; refOf = keptRefs(run);
    const h = (run.family || 'change') === 'change' ? nowHash(s) : null;
    changed = !h || !run.inputHash ? 'unknown' : h === run.inputHash ? 'no' : 'yes';
  }
  // every statistic and text of the registry, in its order, then any other the rows hold: a saved output that names a column keeps it when
  // no row of this run holds it (the permutation p before the resampling is run), its cells empty
  const statNames = new Set(Object.keys(STATS)), textNames = new Set(Object.keys(TEXT_LABELS));
  for (const r of rows) { for (const k of Object.keys(r.stats || {})) statNames.add(k); for (const k of Object.keys(r.texts || {})) if (!SKIP_TEXTS.has(k)) textNames.add(k); }
  const stats = [...Object.keys(STATS).filter(k => statNames.has(k)), ...[...statNames].filter(k => !STATS[k]).sort()];
  const texts = [...Object.keys(TEXT_LABELS).filter(k => textNames.has(k)), ...[...textNames].filter(k => !TEXT_LABELS[k]).sort()];
  const labelNames = new Set(Object.keys(LABELS));
  for (const r of rows) for (const k of Object.keys(r.labels || {})) labelNames.add(k);
  const labels = [...Object.keys(LABELS), ...[...labelNames].filter(k => !LABELS[k]).sort()];
  const cols = simpleColumns([
    ['run', 'Run', 'text', () => runId], ['id', 'Result ID', 'text', r => r.id], ['analysis', 'Analysis', 'text', r => r.analysis, ['synthesis', 'code']],
    ['title', 'Title', 'text', r => r.title], ['section', 'Section', 'text', r => r.section], ['kind', 'Kind', 'text', r => r.kind], ['set', 'Set', 'text', r => r.set],
    ['group', 'Group', 'text', r => r.group, ['level']], ...labels.map(k => [`label_${k}`, LABELS[k] || k, 'text', r => r.labels?.[k] ?? '']),
    ['term', 'Term', 'text', r => r.term], ['measure', 'Measure', 'text', r => r.measure],
    ['first', 'Compared, first', 'text', r => pairOf(r)?.a ?? ''], ['second', 'Compared, second', 'text', r => pairOf(r)?.b ?? ''],
    ['first_named', 'Compared, first (trials)', 'text', r => (pairOf(r) ? named(pairOf(r).a, pairOf(r).ka) : '')], ['second_named', 'Compared, second (trials)', 'text', r => (pairOf(r) ? named(pairOf(r).b, pairOf(r).kb) : '')],
    ['order', 'Order', 'number', r => r.order],
    ...stats.map(k => [k, STATS[k]?.[0] || SURVIVAL_STATS[k]?.[0] || k, 'number', r => (typeof r.stats?.[k] === 'number' ? r.stats[k] : null)]),
    ...texts.map(k => [k, TEXT_LABELS[k] || k, 'text', r => r.texts?.[k] ?? '']),
    ['text', 'Result', 'text', r => r.text || ''], ['note', 'Note', 'text', r => r.note || ''], ['of', 'Read from', 'text', r => r.of || ''], ['units_read', 'Units read', 'number', r => (Array.isArray(r.reads) ? r.reads.length : null)],
    ['changed', 'Data changed since', 'text', r => changed ?? r.changed],
    ['method', 'Method', 'text', r => (want === 'analyses' ? r.method : changeRowMethod(r, plan).line)],
  ]);
  return { rows, refOf, cols, methods: kept => (want === 'analyses' ? [...new Set(kept.map(r => r.method).filter(Boolean))].map(line => ({ line })) : changeRowsMethods(kept, plan)) };
});
