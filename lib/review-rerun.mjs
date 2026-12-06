// A review's pooled results run again when their data changed, without the window (docs/Research_Coverage_2026-11.md section 10, item 1;
// work queue row 81). The window does this by itself (lib/auto-rerun.mjs runPass, then runRPass for what only R gives); a change file applied
// with the window closed left them stale until the project was opened. This works on a plain state object, as tools/lykos-after-build.mjs and
// tools/lykos-analyze.mjs hold one, and uses the same pure steps the window uses, so the same scripts give the same numbers:
//   a pairwise or comparison result   lib/pooled-plan.mjs rerunPooled (JavaScript), and pairwiseR / comparisonR then pairwiseFromR / comparisonFromR
//                                     for a result that had what only R gives, or a model only R fits
//   a proportion read from a table    lib/rebuild-analyses.mjs rebuildProportion (JavaScript), or the page's R script (lib/pooled-r.mjs proportionScript)
//   the other kinds                   lib/rerun-kinds.mjs, as the window runs them: the saved survival analysis and its sensitivity analyses,
//                                     diagnostic accuracy (s.dta), a network (s.nma.result), advanced R analyses, propensity designs
// `runR(packages, code)` is the R engine (tools/node-r.mjs in Node; null: what needs R is listed as left, and a result whose JavaScript update
// had R parts is kept as checking, so the window's R step finishes it when the project opens). Settings are always the kept result's own.
import { lib_outcomes$PRIMARY as PRIMARY, lib_outcomes$analysisOf as analysisOf, lib_outcomes$outcomes as outcomes } from "../boot.mjs";
import { pooledInputs, pooledInputStatus } from './analysis-inputs.mjs';
import { staleResults, recompute, hadR, AUTHOR, noted, loadNotes } from './auto-rerun.mjs';
import { saveAnalysis } from './i2-q.mjs';
import { rebuildProportion } from './rebuild-analyses.mjs';
import { isContrast } from './contrast-counts.mjs';
import { proportionScript } from './pooled-r.mjs';
import { compactSvg } from './figure.mjs';

const nameOf = (s, slot) => outcomes(s).find(o => o.id === slot)?.name || (slot === PRIMARY ? 'Primary outcome' : slot);

/** The R step of a pooled result's plan (rerunPooled's { plan, kind }): the result as the Run keeps it. Shared with lib/auto-rerun.mjs runRPass. */
export async function pooledViaR(m, p, runR) {
  const { packages, code } = p.kind === 'comparison' ? m.comparisonR(p.plan) : m.pairwiseR(p.plan);
  const res = await runR(packages, code, () => {});
  return p.kind === 'comparison' ? m.comparisonFromR(p.plan, res) : m.pairwiseFromR(p.plan, res);
}

/** A proportion read from a table, pooled by R with the page's script and its kept settings, as the page keeps it. */
export async function proportionViaR(s, oid, runR) {
  const a = analysisOf(s, oid), d = (s.outcomes || []).find(x => x.id === oid)?.derived, mod = a.moderator || '';
  const inputs = pooledInputs(s, mod, 'PR', oid), transform = a.measure === 'PFT' ? 'PFT' : 'PLO', method = a.method || 'REML';
  const rows = inputs.ready.map(u => ({ label: u.label, study: u.paperId, events: u.events, n: u.n, level: u.subgroup }));
  const order = [...new Set((d?.subgroup?.levels || []).map(([, l]) => String(l)))];
  const { code } = proportionScript({ rows, method, subgroups: !!mod, order, transform });
  const res = await runR(['metafor', 'svglite'], code, () => {});
  for (const k of ['svg', 'funnel']) if (res[k]) res[k] = compactSvg(res[k]);
  return { ...res, measure: a.measure, method, derived: true, settings: a.settings, labels: rows.map(r => r.label), units: inputs.ready.map(u => u.id), sources: inputs.ready.map(u => u.key),
    levels: rows.map(r => (r.level == null ? null : String(r.level))), zeroEvents: a.zeroEvents, moderator: mod, moderatorLabel: a.moderatorLabel || '', inputSnapshot: inputs.snapshot,
    outcomeId: oid, outcomeName: a.outcomeName, engine: 'r', rebuilt: new Date().toISOString(), at: new Date().toISOString() };
}

/**
 * What waits: [{ key, name, kind }] for every pooled result whose inputs changed, and every other kind lib/rerun-kinds.mjs runs (the saved
 * survival analysis and its sensitivity analyses, accuracy, the network, advanced R analyses, propensity designs; kind 'job', with the job).
 * Cheap: no statistics load.
 */
export async function staleReviewResults(s) {
  const out = [];
  for (const j of staleResults(s)) if (j.key.startsWith('analysis:')) out.push({ key: j.key, name: nameOf(s, j.key.slice(9)), kind: 'pooled' });
  const { staleKinds } = await import('./rerun-kinds.mjs');
  for (const job of await staleKinds(s)) out.push({ key: job.key, name: job.name, kind: 'job', job });
  return out;
}

/**
 * Every stale review result run again on `s` (changed in place). Answers { rebuilt: [{ key, name, engine }], left: [{ key, name, reason }] }.
 * `runR` is called only for a result that needs it, so a project with nothing stale, or nothing that needs R, never starts R. `rParts: false`
 * runs R only where JavaScript cannot give the numbers (a model only R fits, accuracy, a network): a result whose numbers JavaScript gives and
 * whose R parts (Egger, leave-one-out, R's figures) were kept is updated in JavaScript and waits as checking for the window's R step, since
 * starting R with metafor and svglite in Node took 6 s on a quiet machine and 58 s at load 25 (tools/node-r.mjs, 30 Nov 2026).
 */
export async function rerunReviews(s, { runR = null, author = AUTHOR, rParts = true } = {}) {
  const rebuilt = [], left = [], todo = await staleReviewResults(s);
  if (!todo.length) return { rebuilt, left };
  const m = await Promise.all([import('./dataset-analysis.mjs'), import('./pooled-plan.mjs')]).then(([da, pp]) => ({ ...da, ...pp }));
  const fail = (job, e) => left.push({ key: job.key, name: job.name, reason: String(e?.message || e).slice(0, 200) });
  for (const job of todo) {
    try {
      if (job.kind === 'job') {   // lib/rerun-kinds.mjs: with the settings it was run with, the kept result a version
        const { runJob } = await import('./rerun-kinds.mjs'), j = job.job, r = await runJob(j, s, runR);
        if (!r.result) { left.push({ key: job.key, name: job.name, reason: r.reason }); continue; }
        await loadNotes();
        noted(j.key, st => j.write(st, r.result, { author }), { summarize: j.summarize })(s);
        rebuilt.push({ key: job.key, name: job.name, engine: `${j.r ? 'r' : 'js'}${j.stale(s) ? ', still reads as changed' : ''}` }); continue;
      }
      const slot = job.key.slice(9), kept = analysisOf(s, slot), d = (s.outcomes || []).find(x => x.id === slot)?.derived;
      if (d && !isContrast(d)) {   // a proportion read from a table
        const withR = runR && rParts && hadR(kept), js = withR ? null : rebuildProportion(s, slot);
        const res = js || (runR ? await proportionViaR(s, slot, runR) : null);
        if (!res) { left.push({ ...job, reason: 'Its model is fitted in R' }); continue; }
        saveAnalysis(s, slot, res, { author });
        rebuilt.push({ key: job.key, name: job.name, engine: res.engine }); continue;
      }
      const p = m.rerunPooled(s, slot);
      if (p.result && !(runR && rParts && hadR(kept))) {   // JavaScript gives it all (or no R here: kept as checking, R finishes it in the window)
        const r = recompute(s, job.key, m);
        if (!r.write) { left.push({ ...job, reason: r.reason || 'Not run' }); continue; }
        r.write(s);
        rebuilt.push({ key: job.key, name: job.name, engine: r.r ? 'js (R waits for the window)' : 'js' }); continue;
      }
      if (p.result || p.reason === 'Only R gives this model') {
        if (!runR) { left.push({ ...job, reason: p.reason || 'Only R gives part of it' }); continue; }
        // a model only R fits has no strict plan: the plan the Run itself makes, with the kept settings
        const plan = p.plan ? p : (() => { const kind = isContrast(d) ? 'comparison' : 'pairwise', set = m.keptSettings(kept);
          return { kind, plan: kind === 'comparison' ? m.comparisonPlan(s, slot, set) : m.pairwisePlan(s, slot, set) }; })();
        if (!plan.plan.ok) { left.push({ ...job, reason: plan.plan.reason }); continue; }
        let viaR;
        try { viaR = await pooledViaR(m, plan, runR); }
        catch (e) {
          // as a Run does when R fails behind its JavaScript result: the JavaScript numbers, no longer waiting for R
          if (!p.result) throw e;
          saveAnalysis(s, slot, p.result, { author });
          rebuilt.push({ key: job.key, name: job.name, engine: `js (R failed: ${String(e?.message || e).slice(0, 120)})` }); continue;
        }
        saveAnalysis(s, slot, viaR, { author });
        rebuilt.push({ key: job.key, name: job.name, engine: 'r' }); continue;
      }
      left.push({ ...job, reason: p.reason });
    } catch (e) { fail(job, e); }
  }
  // what the check above saw as stale must now read as current
  for (const r of rebuilt) if (r.key.startsWith('analysis:') && pooledInputStatus(s, analysisOf(s, r.key.slice(9)), r.key.slice(9)) === 'stale') r.engine += ', still reads as changed';
  return { rebuilt, left };
}
