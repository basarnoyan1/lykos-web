// A review's analysis run the first time, or again with other settings, without the window (docs/Research_Coverage_2026-11.md section 10,
// item 2; tools/lykos-analyze.mjs `pool`). The window's Run does this from Analysis, Accuracy and Network; the same plans and scripts are used
// here, so the result is the one the Run would keep: an outcome's pooled effect (lib/pooled-plan.mjs pairwisePlan or comparisonPlan, a
// proportion read from a table by lib/rebuild-analyses.mjs), diagnostic accuracy (lib/dta.mjs) or a network (lib/nma.mjs).
// With `runR` the result is R's, as a Run's ends (its figures, Egger, leave-one-out); without it, a result JavaScript gives is kept as checking
// so the window's R step finishes it, and one only R gives is refused with its reason.
import { lib_outcomes$PRIMARY as PRIMARY, lib_outcomes$outcomes as outcomes, lib_outcomes$analysisOf as analysisOf, lib_outcomes$setAnalysis as setAnalysis } from "../boot.mjs";
import { saveAnalysis } from './i2-q.mjs';
import { isContrast } from './contrast-counts.mjs';
import { AUTHOR } from './auto-rerun.mjs';

export const DEFAULTS = Object.freeze({ method: 'REML', test: 'z', pi: 'follow', moderator: '' });

/** The outcome a reference names: its id, or its name (any case). */
export function outcomeRef(s, ref) {
  const r = String(ref ?? '').trim(), all = outcomes(s);
  if (!r) return null;
  return all.find(o => o.id === r) || all.find(o => o.name === r) || all.find(o => o.name.toLowerCase() === r.toLowerCase()) || null;
}

const mark = () => `ar${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Runs `target` ('dta', 'nma', or an outcome's id or name) on `s` (changed in place) with `settings` ({ measure, method, test, pi, moderator };
 * what is left out is the kept result's, else DEFAULTS). Answers { name, engine, result } or throws with the reason it cannot run.
 */
export async function poolTarget(s, target, settings = {}, { runR = null, author = AUTHOR } = {}) {
  if (target === 'dta') {
    const { dtaInputs, rCode, fromR, MIN_BIVARIATE } = await import('./dta.mjs');
    const now = dtaInputs(s), method = settings.method || s.dta?.method || 'REML';
    if (!['REML', 'DL'].includes(method)) throw new Error('The accuracy model is REML or DL');
    if (now.ready.length < 2) throw new Error(`${now.ready.length} complete 2×2 tables, two are needed`);
    if (!runR) throw new Error('Only R fits the accuracy model');
    s.dta = fromR(await runR(['metafor'], rCode(now.ready, { method }), () => {}), now.ready, { method, snapshot: now.snapshot });
    return { name: 'Diagnostic accuracy', engine: 'r', result: s.dta, note: s.dta.biv ? '' : `bivariate model: ${s.dta.bivError || `needs ${MIN_BIVARIATE} studies`}` };
  }
  if (target === 'nma') {
    const { nmaInputs, buildNetwork, rCode, fromR } = await import('./nma.mjs');
    const now = nmaInputs(s);
    if (now.ready.length < 2) throw new Error(`${now.ready.length} studies with complete arms, two are needed`);
    if (!now.connected) throw new Error('The network is not connected');
    if (!runR) throw new Error('Only R fits the network model');
    const net = buildNetwork(now.ready, now.measure, now.order);
    s.nma = { ...s.nma, result: fromR(await runR(['metafor'], rCode(net), () => {}), net, { measure: now.measure, order: now.order, snapshot: now.snapshot }) };
    return { name: 'Network meta-analysis', engine: 'r', result: s.nma.result };
  }
  const o = outcomeRef(s, target);
  if (!o) throw new Error(`No outcome ${target}: ${outcomes(s).map(x => `${x.id} (${x.name})`).join(', ')}`);
  const slot = o.id, kept = analysisOf(s, slot), d = (s.outcomes || []).find(x => x.id === slot)?.derived;
  const pp = await import('./pooled-plan.mjs');
  const set = { ...DEFAULTS, ...(kept ? pp.keptSettings(kept) : {}), measure: o.measure, ...Object.fromEntries(Object.entries(settings).filter(([, v]) => v != null && v !== '')) };
  if (d && !isContrast(d)) {   // a proportion read from a table: the page's settings are the model and the transformation
    const { rebuildProportion } = await import('./rebuild-analyses.mjs'), { proportionViaR } = await import('./review-rerun.mjs');
    const measure = set.measure === 'PFT' ? 'PFT' : 'PR';
    setAnalysis(s, slot, { ...(kept || {}), measure, method: set.method, derived: true, moderator: set.moderator, outcomeId: slot, outcomeName: o.name });
    const res = runR ? await proportionViaR(s, slot, runR) : rebuildProportion(s, slot);
    if (!res) { setAnalysis(s, slot, kept); throw new Error('Only R fits this model'); }
    saveAnalysis(s, slot, res, { author });
    return { name: o.name, engine: res.engine, result: analysisOf(s, slot) };
  }
  const kind = isContrast(d) ? 'comparison' : 'pairwise';
  const plan = kind === 'comparison' ? pp.comparisonPlan(s, slot, set) : pp.pairwisePlan(s, slot, set);
  if (!plan.ok) throw new Error(plan.reason);
  if (runR) {
    const { pooledViaR } = await import('./review-rerun.mjs');
    saveAnalysis(s, slot, await pooledViaR(pp, { kind, plan }, runR), { author });
    return { name: o.name, engine: 'r', result: analysisOf(s, slot) };
  }
  if (!plan.js) throw new Error('Only R gives this model');
  saveAnalysis(s, slot, { ...plan.build(plan.js), engine: 'js', checking: true, auto: mark() }, { author });
  return { name: o.name, engine: 'js (R waits for the window)', result: analysisOf(s, slot) };
}

export { PRIMARY };
