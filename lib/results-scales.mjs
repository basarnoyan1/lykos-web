// The Summary page's Scales (plan §4.15j, "Scales"; the owner, 18 Nov 2026: "which scales are used in which indication, which papers, how
// to treat these scales and even maybe paperwise smcr scale conversions"): what the app's Extraction › Scales page shows, taken at export
// time from the same modules (lib/scales.mjs scalesInUse, lib/scale-guide.mjs scaleGuide, scaleStudies, studyScales and smcrWorking,
// lib/instrument-crosswalks.mjs), so every number on the page is the number the run pools; the viewer only draws it. Nothing here fits a
// model: on Sham the rows, the sets and every arm's working take about 120 ms in Node (18 Nov 2026), so it needs no worker. A whitelist:
// only the included studies' arms, each by the fields named below; the words and the rules once, not per arm. Pure: no store, no DOM.
import { changeInputs } from './change-records.mjs';
import { withEffects } from './change-synthesis.mjs';
import { guideSets, scaleGuide, scaleStudies, studyScales, smcrWorking, armKey, armStanding } from './scale-guide.mjs';
import { scalesInUse, readinessText } from './scales.mjs';
import { outcomeTable } from './outcome-rows.mjs';
import { instrumentOf } from './instruments.mjs';
import { scaleFacts, scaleTitle, scaleTitleOf, decisionWords } from './scale-names.mjs';
import { crosswalksFor, crosswalkState, convertArm, convertedPools } from './instrument-crosswalks.mjs';
import { lib_cells$cellAt as cellAt, lib_cells$valueOf as valueOf } from "../boot.mjs";

const str = v => String(v ?? '').trim();
const METHOD_WORDS = { linear: 'linear formula', table: 'table lookup', 'percent-change': 'percent-change equivalence' };
const methodWords = c => (c.method === 'stratified' ? `by ${c.covariate?.label || 'level'}` : METHOD_WORDS[c.method] || c.method);
const sourceWords = x => (!x.known ? 'Not in the registry' : x.extended ? 'Built in, extended in this project' : x.builtIn ? 'Built in' : 'This project');

/**
 * The outputs that name each scale: a table whose rendered rows hold a column of instruments or scales ("Instrument", "Instrument, range and
 * direction"), each cell read as a scale through the registry (its code, a name or alias, or a whole title "UPDRS-III: …; 0–108; …").
 * `outputs`: the page's [{ id, model }]. Answers Map code → [output id].
 */
export function scaleOutputs(s, outputs = []) {
  const by = new Map();
  for (const o of outputs) {
    const cols = o.model?.result?.columns || [], at = cols.map((c, i) => (/instrument|scale/i.test(`${c.id} ${c.label || ''}`) ? i : -1)).filter(i => i >= 0);
    if (!at.length) continue;
    for (const row of o.model.result.rows || []) for (const i of at) {
      const cell = str(row[i]); if (!cell) continue;
      const code = (instrumentOf(s, cell) || instrumentOf(s, cell.split(/[:;(]/)[0].trim()))?.code;
      if (!code) continue;
      if (!by.has(code)) by.set(code, []);
      if (!by.get(code).includes(o.id)) by.get(code).push(o.id);
    }
  }
  return by;
}

/**
 * The Scales of the page, or null when no outcome is coded to a scale. `studyOf(paperId)` names the page's study a report stands under (a
 * companion under its trial), or null for a report the page does not hold: its arms are left out. `outputs` are the page's ({ id, model }).
 * { assumedR, formula, rules, inputs, sets, indications, domains, list, unused, uncoded, arms, byStudy }: `list` is scaleGuide's scales with
 * their facts, decision, readiness, crosswalks, studies (arm indices into `arms`) and outputs; `arms` each arm's values and smcrWorking
 * (inputs, result, alternatives by the set's code) and, for a converted scale, the crosswalk and what it made of the arm.
 */
export function summaryScales(s, { studyOf = () => null, outputs = [] } = {}) {
  const t = outcomeTable(s);
  if (!t) return null;
  const u = scalesInUse(s, { table: t.id });
  if (!u.scales.length) return null;
  const inputs = s?.synthesis?.change ? changeInputs(s) : null, g = inputs ? guideSets(inputs) : null, plan = inputs?.plan || {};
  const view = scaleGuide(u, g, s);
  // the arms, the included studies' only, in the synthesis' order; an index each, which the scales and the studies name
  const arms = [], at = new Map();
  // the converted scales' arms as the engine converts them for its "converted to" analyses (lib/change-synthesis.mjs), nothing pooled here
  const conv = plan.conversions || [], made = new Map();
  if (g && conv.length) {
    const pooled = g.all.filter(a => g.prim.has(armKey(a)) || g.sens.has(armKey(a)));
    for (const c of convertedPools(conv, pooled, { effects: x => withEffects(x, { assumedR: g.assumedR }), pool: () => null, minTrials: Infinity }))
      for (const r of c.rows) if (r.converted_from) made.set(armKey(r), r);
  }
  const crosswalkOfArm = a => {
    const c = conv.find(x => x.from === a.instrument); if (!c) return null;
    const x = c.crosswalk, base = { id: x?.id || '', label: x?.label || '', to: c.to, toLabel: instrumentOf(s, c.to)?.label || c.to, state: crosswalkState(x).words,
      citation: x?.source?.citation || '' };
    const r = made.get(armKey(a));
    if (r) return { ...base, formula: r.derivation?.formula || '', assumptions: r.derivation?.assumptions || [], yi: r.yi ?? null, vi: r.vi ?? null,
      change: r.change_used ?? null, sd: r.baseline_sd ?? null };
    if (!x) return { ...base, reason: `no crosswalk to ${base.toLabel}` };
    const row = { ...a, covariate: c.covariates?.[`${a.paper_id}@${a.arm}`] || c.covariates?.[a.paper_id] || null }, k = convertArm(row, x);
    return { ...base, reason: k.error || 'not in the primary pool' };
  };
  const cellText = cell => { const r = cell ? cellAt(s, cell.key) : null; return (r ? str(valueOf(s, r)?.reported) : '') || ''; };
  const SETS = new Map();
  for (const a of g?.all || []) {
    const study = studyOf(a.paper_id); if (!study) continue;
    const w = smcrWorking(a, g, plan), st = armStanding(a, g);
    for (const x of w.alternatives) SETS.set(x.code, x.title);
    at.set(armKey(a), arms.length);
    arms.push({ key: armKey(a), study, trial: str(a.trial), arm: str(a.arm), label: str(a.arm_label), role: str(a.arm_role), slot: str(a.outcome_slot), outcome: str(a.outcome),
      instrument: str(a.instrument), baseline: a.baseline_mean ?? null, sd: a.baseline_sd ?? null, end: a.end_mean ?? null, change: a.change_used ?? null, n: a.n ?? null,
      yi: a.yi ?? null, vi: a.vi ?? null, primary: !!st?.primary, standing: st?.words || '',
      inputs: w.inputs.map(x => ({ v: x.value ?? null, how: x.how, cell: cellText(x.cell) })), result: w.result,
      alts: w.alternatives.map(x => ('value' in x ? { c: x.code, v: x.value } : { c: x.code, k: !!x.kept })),
      ...(conv.some(c => c.from === a.instrument) ? { crosswalk: crosswalkOfArm(a) } : {}) });
  }
  const idx = list => list.map(a => at.get(armKey(a))).filter(i => i != null);
  const usedIn = scaleOutputs(s, outputs), decided = s?.synthesis?.scales || {};
  const list = view.scales.map(x => {
    const f = scaleFacts(x), d = x.decision || { use: 'own' }, own = decided[x.code] || {};
    const studies = scaleStudies(g, x.code).map(st => ({ id: studyOf(st.paper_id), trial: str(st.trial), arms: idx(st.arms) })).filter(st => st.id && st.arms.length);
    return { code: x.code, label: x.label, name: str(x.name), title: scaleTitle(x), domain: str(x.domain), range: f.range, direction: f.direction, rater: f.rater,
      min: x.min ?? null, max: x.max ?? null, higher: x.higher ?? null, source: sourceWords(x), studies: x.studies, arms: x.arms,
      byIndication: x.byIndication, decision: { use: d.use, ...(d.to ? { to: d.to, toLabel: instrumentOf(s, d.to)?.label || d.to } : {}), ...(d.crosswalk ? { crosswalk: d.crosswalk } : {}) },
      words: decisionWords(s, d), role: x.role, why: str(own.why), at: str(own.at).slice(0, 10),
      readiness: g ? readinessText(g.readiness?.[x.code], x.studies, { assumedR: g.assumedR }) : '',
      crosswalks: crosswalksFor(s, x.code).map(c => ({ id: c.id, label: c.label, to: c.to, toLabel: instrumentOf(s, c.to)?.label || c.to, method: methodWords(c),
        state: crosswalkState(c).words, ready: crosswalkState(c).ready, chosen: d.use === 'convert' && d.to === c.to && (!d.crosswalk || d.crosswalk === c.id),
        citation: str(c.source?.citation), doi: str(c.source?.doi), pmid: str(c.source?.pmid), table: str(c.source?.table), checked: str(c.source?.checked), note: str(c.source?.note) })),
      studyArms: studies, outputs: usedIn.get(x.code) || [] };
  });
  // a study's outcomes and their scales, its companions' with them: what Studies shows of it
  const byStudy = {};
  for (const a of g?.all || []) {
    const study = studyOf(a.paper_id); if (!study || byStudy[study]?.done?.has(a.paper_id)) continue;
    const e = byStudy[study] ||= { done: new Set(), outcomes: [] };
    e.done.add(a.paper_id);
    for (const o of studyScales(g, a.paper_id)) e.outcomes.push({ slot: str(o.outcome_slot), outcome: str(o.outcome), instrument: str(o.instrument), primary: !!o.primary, arms: idx(o.arms) });
  }
  const rule = g ? smcrWorking({}, g, plan) : null;
  return {
    assumedR: g?.assumedR ?? null, formula: rule?.formula || [], rules: rule?.rules || [], inputs: rule ? rule.inputs.map(x => x.label) : [],
    sets: Object.fromEntries(SETS), indications: view.indications, domains: view.domains, list,
    unused: u.unused.map(x => ({ indication: x.indication, scales: x.scales.map(y => ({ code: y.code, label: y.label, title: scaleTitleOf(s, y.code) })) })),
    uncoded: [...new Set(u.uncodedIds.map(studyOf).filter(Boolean))],
    arms, byStudy: Object.fromEntries(Object.entries(byStudy).map(([k, v]) => [k, v.outcomes])),
  };
}
