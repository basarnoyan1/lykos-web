// A dataset column derived from the cited analysis run (work queue rows 62 (1), 63 (d), 64 (b)): a column that restates the run, such as
// the analysis set of each trial of Sham's carry-over table, holds its recipe and is recomputed from the run's record, not kept by a script
// outside the project. The owner, 22 Nov 2026: "in all analyses all data should be always synced so all analysis should be automatic and should
// always detect if something changed". The recipe, on the column:
//   derived: { from: 'run', by: <column id of the row's study, its label>, sets: [[<output id>, <value>], ...], otherwise: <value> }
// A row's value is that of the first set whose output reads one of the study's units in the cited run (s.externalOutputs.analysis.run, its
// record in s.analysisRuns), else `otherwise`. Before each automatic pass (lib/auto-rerun.mjs) the cells that differ by content are written;
// a tool outside the app lists them (staleDerived). A recipe that cannot be read now (no cited run, an output the run lacks) leaves the
// cells as they are and says why. Pure.
import { lib_dates$plural as plural } from "../boot.mjs";

/** The cited run's record ({ trials, rows | outputs }), or null. */
export function registeredRun(s) {
  const id = s?.externalOutputs?.analysis?.run?.id;
  return id ? (s.analysisRuns || []).find(r => r?.id === id) || null : null;
}

/** The study labels each output of a run reads: (output id) → Set of labels, or null when the run has no such output. */
function readerOf(s, run) {
  const label = new Map((s.papers || []).map(p => [p.id, p.label || p.id])), outs = new Map((run.rows || run.outputs || []).map(o => [o.id, o])), memo = new Map();
  return id => {
    if (!memo.has(id)) {
      const o = outs.get(id);
      // a unit is "3~o1@arm1" or "3@arm2": the study's place in the run's trials first
      memo.set(id, o ? new Set((o.reads || []).map(u => label.get(run.trials?.[Number(String(u).split(/[~@]/)[0])])).filter(Boolean)) : null);
    }
    return memo.get(id);
  };
}

/** What is wrong with a recipe, or ''. */
export function derivedProblem(d, c) {
  const r = c?.derived;
  if (!r || r.from !== 'run') return 'not derived from the run';
  if (!(d.columns || []).some(x => x.id === r.by)) return `no column ${r.by} names the study`;
  if (!Array.isArray(r.sets) || !r.sets.length || !r.sets.every(x => Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string')) return 'no sets';
  return typeof r.otherwise === 'string' ? '' : 'no value for a study no set reads';
}

/**
 * The derived cells that differ from the cited run now: [{ id, column, cells: [[row index, from, to]] }] (nothing is written here).
 * `errors` gets { id, column, reason } for each recipe that cannot be read.
 */
export function changedDerived(s, errors = []) {
  const out = [], run = registeredRun(s);
  let reads = null;
  for (const d of s.datasets || []) for (const c of d?.columns || []) {
    if (!c?.derived) continue;
    const bad = derivedProblem(d, c) || (run ? '' : 'no cited run');
    if (bad) { errors.push({ id: d.id, column: c.id, reason: bad }); continue; }
    reads ||= readerOf(s, run);
    const sets = c.derived.sets.map(([oid, value]) => [reads(oid), value, oid]), lacking = sets.filter(x => !x[0]).map(x => x[2]);
    if (lacking.length) { errors.push({ id: d.id, column: c.id, reason: `the cited run ${run.id} has no output ${lacking.join(', ')}` }); continue; }
    // a row whose study names no record is left as it is and said (a renamed study is not "in no set")
    const cells = [], known = new Set((s.papers || []).map(p => p.label || p.id)), unknown = [];
    (d.rows || []).forEach((row, i) => {
      const study = String(row?.[c.derived.by] ?? '');
      if (!known.has(study)) { unknown.push(study || `row ${i + 1}`); return; }
      const now = sets.find(([set]) => set.has(study))?.[1] ?? c.derived.otherwise, was = row?.[c.id] ?? '';
      if (String(was) !== now) cells.push([i, was, now]);
    });
    if (unknown.length) errors.push({ id: d.id, column: c.id, reason: `no record is named ${unknown.join(', ')}` });
    if (cells.length) out.push({ id: d.id, column: c.id, run: run.id, cells });
  }
  return out;
}

/** Writes those cells into the state (inside an update). */
export function applyDerived(st, changed) {
  for (const c of changed) {
    const d = (st.datasets || []).find(x => x.id === c.id);
    if (d) for (const [i, , now] of c.cells) if (d.rows?.[i]) d.rows[i][c.column] = now;
  }
  return st;
}

/**
 * A dataset copied from a run by a script outside the app (work queue row 62 (3)) records the run it was made on in its source:
 * `source.run = { id, dataHash }`. It is stale when that fingerprint is not the cited run's data: by content, so a run remade in the
 * same folder, or registered again under the same name, is still caught. The app cannot remake such a copy; it is only listed.
 * [{ id, made: { id, dataHash }, run: { id, dataHash } | null }]
 */
export function staleRunCopies(s) {
  const run = registeredRun(s), out = [];
  for (const d of s?.datasets || []) {
    const made = d?.source?.run;
    if (!made || typeof made.dataHash !== 'string' || !made.dataHash) continue;
    if (!run?.dataHash || made.dataHash !== run.dataHash) out.push({ id: d.id, made: { id: made.id || '', dataHash: made.dataHash }, run: run ? { id: run.id, dataHash: run.dataHash || '' } : null });
  }
  return out;
}

/** For a tool outside the app: one line per derived column that is stale or cannot be read, and per run copy made on other data; [] when every one follows the run. */
export function staleDerived(s) {
  const errors = [], lines = changedDerived(s, errors).map(c => `dataset ${c.id}, column ${c.column}: ${plural(c.cells.length, 'cell differs', 'cells differ')} from run ${c.run}`);
  const copies = staleRunCopies(s).map(c => c.run
    ? `dataset ${c.id}: made on the data of run ${c.made.id || c.made.dataHash}${c.made.id === c.run.id ? ` (data ${c.made.dataHash})` : ''}; the cited run ${c.run.id} reads other data (${c.run.dataHash || 'no fingerprint'}): make it again`
    : `dataset ${c.id}: made on run ${c.made.id || c.made.dataHash}; no run is cited`);
  return [...lines, ...errors.map(e => `dataset ${e.id}, column ${e.column}: not derived (${e.reason})`), ...copies];
}
