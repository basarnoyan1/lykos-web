// A project's catalogue for the meta-analysis planner (lib/analysis-opportunities.mjs) and advisor (lib/analysis-advisor.mjs): what is
// extracted, what could still be extracted from a full text, what the studies do not report, and the plan as registered. Reads the state
// it is given and writes nothing.
//
//   catalogFromState(s)   { plan, studies, outcomes, fields, arms, patients }   patients: the pooled patient table as a dataset, when there is one
//   planFromState(s)      the plan the advisor keeps as registered
//
// A study's value is extractable when it is missing and not marked "not reported" and the study has a full text in the project; it is
// unreported when the extraction marked it not found (only the authors can give it). The plan is registered when the project records a
// registration (an identifier or a date). Its measure is the analysis setting, its subgroups and sensitivity sets are the statistical
// analysis plan's and the change synthesis plan's. The setting can be edited after registration, so the advisor names its source.
import { poolEligible, pooledInputs } from './analysis-inputs.mjs';
import { lib_outcomes$outcomes as outcomes, lib_outcomes$PRIMARY as PRIMARY, lib_outcomes$fieldFor as fieldFor } from "../boot.mjs";
import { lib_effect_measures$inputFields as inputFields, lib_effect_measures$measureOf as measureOf } from "../boot.mjs";
import { lib_fields$fields as fields, lib_fields$valueFor as valueFor } from "../boot.mjs";
import { patientDataset } from './dataset-analysis-core.mjs';
import { lib_cells$patientCountOf as patientCountOf, lib_cells$patientStudyIdsOf as patientStudyIdsOf, lib_cells$valueOf as valueOf, lib_cells$cellsOf as cellsOf, lib_cells$addressOf as addressOf } from "../boot.mjs";

const present = v => v != null && String(v).trim() !== '';
const hasFullText = p => !!(p.pdfRel || p.pdfHash || p.fullText);

const TWO_ARM = new Set(['binary', 'continuous', 'rate', 'generic']);
const valueText = (s, pid, key) => { const v = valueOf(s, { study: pid, column: key }); return v && v.availability !== 'not_found' ? v.value ?? v.reported : null; };
const SINGLE = /\b(single[\s-]?arm|single[\s-]?group|case[\s-]?series|case[\s-]?reports?|non[\s-]?comparative|uncontrolled|one[\s-]?arm|no comparator|none)\b/i;
// a cohort may have one arm or two, so "cohort" alone says nothing; a comparator field names the other arm or says there is none
const COMPARATIVE = /\b(rct|randomi[sz]ed|comparative|two[\s-]?arm|case[\s-]?control|versus|vs\.?)\b/i;
/** Each study's design and comparator texts, read in one pass over the values: Map pid → { design: [text], comparator: [text] }. */
export function designTexts(s) {
  const out = new Map();
  for (const r of cellsOf(s)) {
    const field = addressOf(r).slice(r.study.length + 1), v = valueOf(s, r);
    const which = /(^|[.:_])comparator$/.test(field) ? 'comparator' : /(^|[.:_])(study_)?design$/.test(field) ? 'design' : null;
    if (!which || !v || v.availability === 'not_found') continue;
    const t = String(v.value ?? v.reported ?? '').trim();
    if (!t) continue;
    const pid = r.study;
    if (!out.has(pid)) out.set(pid, { design: [], comparator: [] });
    out.get(pid)[which].push(t);
  }
  return out;
}
/** Whether a study compares arms: its comparator field first (named, or none), then its design; null when neither says. */
export function comparativeOf(t) {
  if (!t) return null;
  if (t.comparator.length) return !t.comparator.every(x => SINGLE.test(x));
  if (t.design.some(x => SINGLE.test(x))) return false;
  return t.design.some(x => COMPARATIVE.test(x)) ? true : null;
}

export function planFromState(s) {
  const r = s.registration || {}, ids = Object.values(r.values || {}).map(v => v?.id || v?.registration || '').filter(present);
  const entered = !!(r.dates?.registeredAt || ids.length || present(s.protocol?.registration) || present(s.paper?.registration));
  // a plan locked in the record (registration.lockedPlan: the text as sent to the registry, with its hash) is the plan every later analysis
  // is checked against, whether or not the registry's identifier has been entered yet; the source says which of the two it is
  const locked = r.lockedPlan?.locked ? r.lockedPlan : null, registered = entered || !!locked;
  const change = s.synthesis?.change;
  const plan = { registered, source: !registered ? null : locked && !entered ? `${locked.registry || 'registry'} plan as ${r.status === 'submitted' ? 'submitted' : 'recorded'}, locked ${locked.recordedAt || ''}`.trim()
    : r.form ? `${r.form} registration` : 'registration', ...(locked ? { locked: true } : {}) };
  const measure = s.analysis?.measure || s.settings?.measure;
  if (measure) plan.measure = measure;
  if (s.settings?.method) plan.estimator = s.settings.method;
  const subgroups = [...(s.sap?.subgroups || []), ...(change?.subgroups || []).map(g => g?.by).filter(present)];
  if (subgroups.length) plan.subgroups = [...new Set(subgroups.map(String))];
  if (change) {
    plan.model = 'multilevel'; plan.robust = true;
    if (change.assumedR != null) plan.assumedR = change.assumedR;
    const sens = (change.sensitivity || []).map(d => d?.id || d?.code || d?.label || d?.title).filter(present);
    if (sens.length) plan.sensitivity = sens;
    // the terms are a list, or { terms: [{ var, … }] } as the change plan keeps them
    const terms = Array.isArray(change.moderators) ? change.moderators : change.moderators?.terms || [];
    if (terms.length) plan.metaRegression = [...new Set(terms.map(m => (typeof m === 'object' ? m?.var || m?.by || m?.id : m)).filter(present).map(String))];
  }
  const sap = (s.sap?.analyses || []).map(a => String(a.method || '')).join(' ');
  if (/egger|funnel|small.?study|publication bias/i.test(sap)) plan.smallStudy = true;
  if (/hartung|knapp|hksj/i.test(sap)) plan.ci = 'hksj';
  if (/network/i.test(sap)) plan.network = true;
  plan.outcomes = outcomes(s).map(o => o.id);
  return plan;
}

/** Why a paper has no row for an outcome: 'unreported' when a missing input is marked not found, else 'extractable' or 'no-full-text'. */
function missingKind(s, paper, measure, outcomeId, fullText = hasFullText(paper)) {
  if (inputFields(measure).some(f => valueOf(s, { study: paper.id, column: fieldFor(f, outcomeId) })?.availability === 'not_found')) return 'unreported';
  return fullText ? 'extractable' : 'no-full-text';
}

export function catalogFromState(s) {
  // one entry per study: a report linked to another included report (`reportOf`) is that study's, not a study of its own (Sham: 140
  // included reports, 116 studies; row 70), and a study has a full text when any of its reports has one
  const included = poolEligible(s), ids = new Set(included.map(p => p.id)), leadOf = p => (p.reportOf && ids.has(p.reportOf) ? p.reportOf : p.id);
  const papers = included.filter(p => leadOf(p) === p.id), withText = new Set(included.filter(hasFullText).map(leadOf));
  const plan = planFromState(s), designs = designTexts(s);
  const modFields = fields(s).filter(f => !f.analysis && ['number', 'integer', 'category', 'select', 'boolean', 'text'].includes(f.type || 'text'));
  const outs = outcomes(s).map(o => {
    const measure = o.measure || s.analysis?.measure || s.settings?.measure || 'SMD';
    const pi = pooledInputs(s, '', measure, o.id);
    // a unit read from a table's text names its study by paperId; one entered per study carries the paper itself
    const studyOf = u => u.paper?.id ?? u.paperId ?? u.id;
    const rows = pi.units.map(u => ({ study: studyOf(u), ...(u.arm != null ? { arm: u.arm } : {}), values: u.values, assumedR: !!u.assumedR, ...(u.contrast && u.split ? { sharedControl: studyOf(u) } : {}) }));
    // a study is extractable when it already holds part of the outcome's inputs; one with none may or may not report it (maybe: read its
    // full text); a single-arm study cannot give a comparison between arms (27 Nov 2026, the ASD review: 18 case series were counted as
    // extractable for "Dynamic vs rigid")
    const inputs = inputFields(measure).map(f => fieldFor(f, o.id)), family = measureOf(measure).family;
    const twoArm = TWO_ARM.has(family), hasInput = p => inputs.some(k => present(valueText(s, p.id, k)));
    const have = new Set(rows.map(r => r.study)), extractable = [], maybe = [], unreported = [], noFullText = [], singleArm = [];
    for (const p of papers) {
      if (have.has(p.id)) continue;
      if (twoArm && comparativeOf(designs.get(p.id)) === false) { singleArm.push(p.id); continue; }
      const kind = missingKind(s, p, measure, o.id, withText.has(p.id));
      (kind === 'unreported' ? unreported : kind === 'no-full-text' ? noFullText : hasInput(p) ? extractable : maybe).push(p.id);
    }
    const started = rows.length > 0 || extractable.length > 0;
    return { id: o.id, label: o.name || o.label || o.id, definition: o.definition || '', derived: o.derived?.kind || '', measure, kind: family, primary: o.id === PRIMARY, rows, extractable, maybe, unreported, noFullText, singleArm, started };
  });
  const catFields = modFields.map(f => {
    const values = {}, extractable = [];
    for (const p of papers) {
      const v = valueFor(s, p.id, f);
      if (v != null) values[p.id] = v;
      else if (valueOf(s, { study: p.id, column: f.id })?.availability !== 'not_found' && withText.has(p.id)) extractable.push(p.id);
    }
    return { key: f.id, label: f.label || f.id, type: f.type === 'integer' ? 'number' : f.type === 'number' ? 'number' : 'category', values, extractable };
  // a free-text field is a moderator only when it has few distinct values (6 at most): otherwise each study is its own level
  }).filter(f => Object.keys(f.values).length >= 2 && (f.type !== 'category' || modFields.find(m => m.id === f.key)?.type !== 'text' || new Set(Object.values(f.values).map(String)).size <= 6));
  // rows carry their moderators so the advisor reads the same values
  for (const o of outs) for (const r of o.rows) r.moderators = Object.fromEntries(catFields.filter(f => present(f.values[r.study])).map(f => [f.key, f.values[r.study]]));
  const withIpd = new Set(patientStudyIdsOf(s));
  return { plan, outcomes: outs, fields: catFields, changePlan: !!s.synthesis?.change,
    studies: papers.map(p => ({ id: p.id, label: p.label || p.id, fullText: withText.has(p.id), patientLevel: withIpd.has(p.id) })),
    arms: [], patients: patientCountOf(s) ? patientDataset(s) : null };
}
