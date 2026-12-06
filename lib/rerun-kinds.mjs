// The kept results besides pooled effects and dataset analyses that run again by themselves when what they read changes (the owner, 19 and
// 22 Nov 2026: analyses always in step with the data; work queue row 88): the saved survival analysis, its saved sensitivity analyses, the
// diagnostic accuracy model, the network meta-analysis, each advanced R analysis and each propensity design. Each is a job the window's
// automatic re-run (lib/auto-rerun.mjs: runRPass for what R fits, runPass for propensity, which is JavaScript) and the command line
// (lib/review-rerun.mjs rerunReviews) run alike:
//   key        its result-versions key (lib/result-versions.mjs), which also names it to the Overview and Saved analyses (lib/auto-rerun-state.mjs)
//   r          whether R fits it
//   snapshot   what it reads now, as text ('gone' or 'unreadable' when it cannot be read: a failure, tried once per change)
//   inputs(st) the same read from another state; live(st) the token of the result listed (its `at`; a Run since writes another)
//   run(state, runR)  { result } or { reason }, on `state` as it is, with the settings it was run with, never a page's draft; pure
//   write(st, result, opts)  the result in place of the kept one, the kept one a version (lib/result-versions.mjs setResult)
//   summarize(before, after)  what changed, in a few words, for its version
// A result kept without its input snapshot or settings ('untracked') is not listed: nothing says what to run it on.
import { setResult, setSurvival } from './result-versions.mjs';

const safe = f => { try { return f(); } catch { return 'unreadable'; } };
const reasonOf = err => String(err?.message || err).slice(0, 160);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** The app's engine answers { json, rScript }; a survival script's answer is that JSON. */
const jsonOf = runR => async (script, progress) => { const res = await runR(['survival'], script, progress || (() => {})); return { ...JSON.parse(res.json), rScript: res.rScript }; };

/** The stale results of these kinds in `s`: [job]. Each kind's code loads only when the project keeps one. */
export async function staleKinds(s) {
  const out = [];
  if (s.survival?.ext?.inputSnapshot && s.survival.ext.inputSpec) {
    const m = await import('./survival-run.mjs');
    if (m.survivalInputStatus(s) === 'stale') {
      const now = st => safe(() => m.survivalSnapshotNow(st));
      out.push({ key: 'survival', name: 'Survival analysis', r: true, snapshot: now(s), inputs: now, live: st => st.survival?.ext?.at ?? null, token: s.survival.ext.at ?? null,
        stale: st => m.survivalInputStatus(st) === 'stale',
        run: async (state, runR) => m.rerunSaved(state, { exec: jsonOf(runR) }),
        write: (st, result, opts) => setSurvival(st, result, opts),
        summarize: (a, b) => { const n = m.patientsChanged(a?.ext?.inputSnapshot, b?.ext?.inputSnapshot); return n ? `${plural(n, 'patient')} changed` : ''; } });
    }
  }
  const sens = (s.survivalSensitivity || []).filter(a => a.snapshot && a.spec);
  if (sens.length) {
    const m = await import('./survival-run.mjs');
    for (const a of sens) {
      if (!m.sensitivityStale(s, a)) continue;
      const key = `sensitivity:${a.id}`, find = st => (st.survivalSensitivity || []).find(x => x.id === a.id);
      const now = st => safe(() => { const x = find(st); return x ? m.survivalSnapshotNow(st, { ext: { inputSpec: x.spec } }) : 'gone'; });
      out.push({ key, name: a.name || 'Sensitivity analysis', r: true, snapshot: now(s), inputs: now, live: st => find(st)?.at ?? null, token: a.at ?? null,
        stale: st => { const x = find(st); return !!x && m.sensitivityStale(st, x); },
        run: async (state, runR) => { const x = find(state); return { result: { ...x, ...(await m.sensitivityRun(state, x.spec, { exec: jsonOf(runR) })) } }; },
        write: (st, result, opts) => setResult(st, key, result, opts),
        summarize: (x, y) => { const n = m.patientsChanged(x?.snapshot, y?.snapshot); return n ? `${plural(n, 'patient')} changed` : ''; } });
    }
  }
  if (s.dta) {
    const m = await import('./dta.mjs');
    if (m.dtaStatus(s) === 'stale') {
      const now = st => safe(() => m.dtaInputs(st).snapshot);
      out.push({ key: 'dta', name: 'Diagnostic accuracy', r: true, snapshot: now(s), inputs: now, live: st => st.dta?.at ?? null, token: s.dta.at ?? null,
        stale: st => m.dtaStatus(st) === 'stale',
        run: async (state, runR) => {
          const now = m.dtaInputs(state), method = state.dta?.method || 'REML';
          if (!now.ready.length) return { reason: 'No study has a complete 2×2 table' };
          return { result: m.fromR(await runR(['metafor'], m.rCode(now.ready, { method }), () => {}), now.ready, { method, snapshot: now.snapshot }) };
        },
        write: (st, result, opts) => setResult(st, 'dta', result, opts),
        summarize: (a, b) => (a?.k !== b?.k ? `${plural(b?.k ?? 0, 'study', 'studies')} (was ${a?.k ?? 0})` : '') });
    }
  }
  if (s.nma?.result) {
    const m = await import('./nma.mjs');
    if (m.nmaStatus(s) === 'stale') {
      const now = st => safe(() => m.nmaInputs(st).snapshot);
      out.push({ key: 'nma', name: 'Network meta-analysis', r: true, snapshot: now(s), inputs: now, live: st => st.nma?.result?.at ?? null, token: s.nma.result.at ?? null,
        stale: st => m.nmaStatus(st) === 'stale',
        run: async (state, runR) => {
          const now = m.nmaInputs(state);
          if (!now.connected) return { reason: 'The network is no longer connected' };
          const net = m.buildNetwork(now.ready, now.measure, now.order);
          return { result: m.fromR(await runR(['metafor'], m.rCode(net), () => {}), net, { measure: now.measure, order: now.order, snapshot: now.snapshot }) };
        },
        write: (st, result, opts) => setResult(st, 'nma', result, opts),
        summarize: (a, b) => (a?.k !== b?.k ? `${plural(b?.k ?? 0, 'study', 'studies')} (was ${a?.k ?? 0})` : '') });
    }
  }
  if ((s.advancedAnalyses || []).length) {
    const m = await import('./advanced-primary.mjs');
    for (const a of s.advancedAnalyses) {
      if (m.advancedInputStatus(a, s) !== 'stale') continue;
      const key = `advanced:${a.id}`, find = st => (st.advancedAnalyses || []).find(x => x.id === a.id);
      const now = st => safe(() => { const x = find(st), d = x && m.advancedSourceById(x.datasetId, st); return d ? m.advancedSnapshot(d, x.kind, x.inputs, x.options) : 'gone'; });
      out.push({ key, name: m.ADVANCED_METHODS.find(x => x.id === a.kind)?.label || 'Advanced analysis', r: true, snapshot: now(s), inputs: now, live: st => find(st)?.at ?? null, token: a.at ?? null,
        stale: st => m.advancedInputStatus(find(st), st) === 'stale',
        run: async (state, runR) => {
          const x = find(state), d = m.advancedSourceById(x.datasetId, state);
          const fresh = await m.runAdvanced(structuredClone(d), x.kind, x.inputs, x.options || {}, { exec: (script, packages) => runR(packages, script, () => {}) });
          return { result: { ...x, ...fresh, id: x.id } };
        },
        write: (st, result, opts) => setResult(st, key, result, opts),
        summarize: (x, y) => (x?.population?.used !== y?.population?.used ? `${plural(y?.population?.used ?? 0, 'row')} used (was ${x?.population?.used ?? 0})` : '') });
    }
  }
  if ((s.propensityAnalyses || []).length) {
    const [m, core] = await Promise.all([import('./propensity.mjs'), import('./dataset-analysis-core.mjs')]);
    for (const a of s.propensityAnalyses) {
      if (!a.inputSnapshot || !a.settings) continue;
      if (m.propensityStatus(a, core.sourceById(a.datasetId, s)) !== 'stale') continue;
      const key = `propensity:${a.id}`, find = st => (st.propensityAnalyses || []).find(x => x.id === a.id);
      const now = st => safe(() => { const x = find(st), d = x && core.sourceById(x.datasetId, st); return d ? m.propensitySnapshot(d, x.settings) : 'gone'; });
      out.push({ key, name: 'Propensity design', r: false, snapshot: now(s), inputs: now, live: st => find(st)?.at ?? null, token: a.at ?? null,
        stale: st => { const x = find(st); return !!x && m.propensityStatus(x, core.sourceById(x.datasetId, st)) === 'stale'; },
        run: async state => {
          const x = find(state), d = core.sourceById(x.datasetId, state);
          return { result: { ...m.runPropensity(structuredClone(d), x.settings), id: x.id } };
        },
        write: (st, result, opts) => setResult(st, key, result, opts),
        summarize: (x, y) => (x?.nRetained !== y?.nRetained ? `${plural(y?.nRetained ?? 0, 'row')} retained (was ${x?.nRetained ?? 0})` : '') });
    }
  }
  return out;
}

/**
 * One job run on `state`: { result } or { reason }. A snapshot that cannot be read is a reason, not a run.
 */
export async function runJob(job, state, runR) {
  if (job.snapshot === 'gone') return { reason: 'The table it reads is no longer in the project' };
  if (job.snapshot === 'unreadable') return { reason: 'A column it reads is gone' };
  if (job.r && !runR) return { reason: 'Only R fits it' };
  try { return await job.run(state, runR); } catch (err) { return { reason: reasonOf(err) }; }
}
