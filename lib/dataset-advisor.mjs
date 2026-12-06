// Which analyses a dataset of the researcher's own needs (the owner, 27 Nov 2026: "powerful as spss, should automatically detect the
// needed analyses"). Pure: it reads a dataset's columns, guesses each column's role from its type, values and name, and proposes the
// analyses the Analyse page runs (lib/dataset-analysis.mjs runAnalysis kinds, lib/advanced-primary.mjs methods), each with its inputs,
// options and reasons. The choice between tests for a pair of columns is lib/test-choice.mjs's; nothing is decided twice.
//
//   adviseDataset(d, { outcome?, group?, plan? })   { roles, proposals, summary }
//     d = { columns: [{ id, label?, type }], rows: [{ [columnId]: value }] }
//     outcome, group: column ids the researcher named; plan: { registered, analyses: [{ kind, inputs }] } (a statistical analysis plan)
//   proposal = { id, kind, runner, title, inputs, options?, priority, reasons, posthoc, registered }
//     runner: 'dataset' (runAnalysis), 'advanced' (lib/advanced-primary.mjs), 'survival' (lib/survival.mjs, R) or null (a note)
//
// Rules: Shapiro–Wilk and Levene through test-choice; 10 events per predictor for logistic and Cox regression and 15 participants per
// predictor for linear regression (Peduzzi et al. 1996; Harrell 2015); a Holm correction beside three or more tests of one outcome;
// rater columns (a shared stem numbered or named rater/observer) for ICC, Bland–Altman or kappa; item columns (a stem numbered 1..k, at least
// three, whole numbers on a short scale) for Cronbach's alpha; a subject column that repeats with a visit column for repeated measures.
import { fitsRole, levelsOf } from './dataset-analysis.mjs';
import { isIdentifier } from './describe.mjs';
import { testChoice } from './test-choice.mjs';
import { lib_dates$plural as plural } from "../boot.mjs";

const isNum = c => c.type === 'number' || c.type === 'integer';
const label = c => c.label || c.name || c.id;
// underscores and hyphens split words, so patient_id and time_months read as their words
const name = c => `${c.id} ${c.label || ''} ${c.name || ''}`.toLowerCase().replace(/[_\-.]+/g, ' ');
const num = v => { if (typeof v === 'number') return Number.isFinite(v) ? v : null; const t = String(v ?? '').trim(); if (!t) return null; const n = Number(t); return Number.isFinite(n) ? n : null; };
const present = v => v != null && String(v).trim() !== '';

// a calendar year or date is not a time to an event (owner, 5 Dec 2026: Kaplan–Meier over "Publication year")
const CALENDAR = /\b(publication|published|calendar|birth|born|year of|in year|era|period|date)\b/;
const FOLLOW = /\b(follow.?up|survival|os|pfs|dfs|tte|to event)\b/;
const TIME = /\b(time|days?|weeks?|months?|years?|follow.?up|survival|duration|os|pfs|dfs|tte)\b/;
const EVENT = /\b(event|status|death|died|dead|deceased|censor\w*|relapse|recurrence|progression|failure|outcome)\b/;
const VISIT = /\b(visit|time.?point|wave|session|period|phase|week|month|day)\b/;
const SUBJECT = /\b(id|patient|participant|subject|case|record)\b/;
const RATER = /^(.*?)[\s_-]*(?:rater|observer|reader|judge|method)?[\s_-]*([a-z]|\d+)$/;

/** Columns sharing a stem and ending in a number or letter: [{ stem, columns }] with at least `min` members. */
const REPEAT_STEM = /(rater|reader|observer|judge|assessor|scorer|coder|method|measure|trial|rep|repeat|session|retest|test|visit|time)s?$/;
const DIMENSION_STEM = /(^|[\s_.-])(d|dim|diam\w*|axis|length|width|height|depth|size|x|y|z)$/;
function stems(cols, min) {
  const by = new Map();
  for (const c of cols) {
    const m = String(c.id).toLowerCase().match(/^(.*?[a-z])[\s_.-]*(\d+|[a-d])$/);
    if (!m) continue;
    // a letter suffix is a repeat only where the stem says so (rater_a, reader_b): elsewhere a, b, c are parts of one thing, such as a tumor's
    // three diameters (preop_d_a, preop_d_b, preop_d_c), and an agreement statistic of them means nothing (owner, 5 Dec 2026)
    if (/^[a-d]$/.test(m[2]) && !REPEAT_STEM.test(m[1])) continue;
    // nor are numbered dimensions repeats (diameter1, axis2, d3)
    if (DIMENSION_STEM.test(m[1])) continue;
    if (!by.has(m[1])) by.set(m[1], []);
    by.get(m[1]).push(c);
  }
  return [...by].filter(([, cs]) => cs.length >= min).map(([stem, columns]) => ({ stem, columns }));
}

/** Each column's role: identifier, subject, time, event, visit, group (2 to 12 levels), binary, numeric, text. */
export function rolesOf(d) {
  const roles = {};
  for (const c of d.columns) {
    const n = name(c), levels = c.type === 'date' ? [] : levelsOf(d, c.id), k = levels.length;
    const values = d.rows.map(r => r[c.id]).filter(present), distinct = new Set(values.map(String)).size;
    if (c.type === 'date') roles[c.id] = 'date';
    else if (SUBJECT.test(n) && distinct < values.length && distinct > 1) roles[c.id] = 'subject';
    else if (isIdentifier(c, d.rows)) roles[c.id] = 'identifier';
    else if (isNum(c) && TIME.test(n) && !CALENDAR.test(n)) roles[c.id] = 'time';
    else if (k === 2 && EVENT.test(n)) roles[c.id] = 'event';
    else if (VISIT.test(n) && k >= 2 && k <= 12) roles[c.id] = 'visit';
    else if (k === 2) roles[c.id] = 'binary';
    else if (isNum(c)) roles[c.id] = 'numeric';
    else if (fitsRole(d, c, 'category')) roles[c.id] = 'group';
    else roles[c.id] = 'text';
  }
  // an event needs a time: without one it is an ordinary yes/no column
  if (!Object.values(roles).includes('time')) for (const [id, r] of Object.entries(roles)) if (r === 'event') roles[id] = 'binary';
  return roles;
}

const EVENT_LEVEL = /^(1|true|yes|y|event|dead|died|death|progressed|progression|failure|failed|relapse|recurrence)$/i;
/** The level of an event column that is the event (as lib/dataset-analysis.mjs kmRun reads it). */
const eventLevelOf = (d, c) => { const lv = levelsOf(d, c.id); return lv.find(l => EVENT_LEVEL.test(l)) || lv[1] || lv[0]; };
/** The dataset as test-choice's table. */
const tableOf = d => ({ unit: 'participant', rows: d.rows.map(r => ({ cells: Object.fromEntries(d.columns.map(c => [c.id, isNum(c) ? num(r[c.id]) : r[c.id]])) })) });
const asTest = (c, roles) => ({ id: c.id, label: label(c), type: isNum(c) && !['binary', 'event', 'group', 'visit'].includes(roles[c.id]) ? 'number' : 'text' });

export function adviseDataset(d, { outcome, group, plan } = {}) {
  const roles = rolesOf(d), col = id => d.columns.find(c => c.id === id), out = [];
  const reg = !!plan?.registered, planned = new Set((plan?.analyses || []).map(a => `${a.kind}:${Object.values(a.inputs || {}).flat().sort().join(',')}`));
  const add = p => {
    const key = `${p.kind}:${Object.values(p.inputs || {}).flat().sort().join(',')}`, isReg = planned.has(key);
    out.push({ runner: 'dataset', ...p, registered: isReg, posthoc: reg && !isReg, reasons: reg && !isReg ? [...p.reasons, 'Not in the statistical analysis plan: report as post hoc.'] : p.reasons });
  };
  const of = r => d.columns.filter(c => roles[c.id] === r);
  // columns of a rater or item set are measured together; they are analysed as a set, not each against the outcome
  const inSets = new Set(stems(d.columns, 2).flatMap(x => x.columns.map(c => c.id)));
  const numeric = of('numeric').filter(c => !inSets.has(c.id)), groups = [...of('group'), ...of('binary')].filter(c => !inSets.has(c.id));
  // rows that repeat per participant are not independent: the tests below say so, and the sizes count participants
  const subject = of('subject')[0], visit = of('visit')[0];
  const repeated = !!subject && new Set(d.rows.map(r => String(r[subject.id] ?? ''))).size < d.rows.length;
  const n = repeated ? new Set(d.rows.map(r => String(r[subject.id] ?? ''))).size : d.rows.length;
  const REPEATS = repeated ? [`Rows repeat per ${subject ? label(subject) : 'participant'}${visit ? ` across ${label(visit)}` : ''}: this treats them as independent. Use one ${visit ? 'visit' : 'row'} per participant (baseline for Table 1), or the repeated-measures model.`] : [];
  const byCol = group ? col(group) : groups.find(g => /\b(group|arm|treatment|allocation|exposure|cohort|sex|gender)\b/.test(name(g))) || null;
  const outCol = outcome ? col(outcome) : null;

  // describe every analysable variable, then Table 1 by the group
  const analysable = d.columns.filter(c => !['identifier', 'subject', 'text', 'date'].includes(roles[c.id]));
  if (analysable.length) add({ id: 'table1', kind: 'table1', title: byCol ? `Table 1 by ${label(byCol)}` : 'Table 1', priority: 1,
    inputs: { ...(byCol ? { group: byCol.id } : {}), variables: analysable.filter(c => c !== byCol).map(c => c.id) }, options: { summary: 'auto' },
    reasons: [`${analysable.length} variables; each continuous one as mean (SD) or median [IQR] by its normality.`, ...REPEATS] });

  // the outcome against the group, and against every other variable when an outcome is named
  const pairs = [];
  if (outCol && byCol && outCol !== byCol) pairs.push([outCol, byCol, 1]);
  else if (byCol) for (const c of [...numeric, ...groups.filter(g => g !== byCol)]) pairs.push([c, byCol, 3]);
  if (outCol) for (const c of [...numeric, ...groups]) if (c !== outCol && c !== byCol) pairs.push([outCol, c, 4]);
  const table = tableOf(d);
  let tests = 0;
  for (const [y, by, priority] of pairs) {
    const ch = testChoice(table, asTest(y, roles), asTest(by, roles));
    if (ch.error || !ch.recommended) continue;
    const t = ch.tests.find(x => x.recommended);
    tests++;
    add({ id: `test:${y.id}:${by.id}`, kind: t.kind, title: `${t.label}: ${ch.question}`, inputs: t.inputs, options: t.options, priority: priority + (repeated ? 2 : 0),
      reasons: [ch.why, ...ch.checks, ...(ch.note ? [ch.note] : []), ...REPEATS], alternatives: ch.tests.filter(x => !x.recommended).map(x => x.label), ecological: ch.ecological });
  }
  if (tests >= 3) add({ id: 'multiplicity', kind: 'note', runner: null, title: 'Multiple comparisons', priority: 2, inputs: {},
    reasons: [`${tests} tests: report Holm-adjusted p values beside the raw ones (p.adjust), or name one primary comparison.`] });

  // regression of a named outcome on the other variables, sized by its events or participants
  if (outCol) {
    const predictors = [...numeric, ...groups].filter(c => c !== outCol).map(c => c.id);
    if (['binary', 'event'].includes(roles[outCol.id])) {
      const lv = levelsOf(d, outCol.id), counts = lv.map(v => d.rows.filter(r => String(r[outCol.id] ?? '').trim() === v).length);
      const events = Math.min(...counts), allowed = Math.floor(events / 10);
      if (predictors.length) add({ id: `logistic:${outCol.id}`, kind: 'logistic', title: `Logistic regression of ${label(outCol)}`, priority: 2,
        inputs: { y: outCol.id, event: lv[counts.indexOf(events)], predictors: predictors.slice(0, Math.max(1, allowed)) }, options: { unadjusted: 'yes' },
        reasons: [`${events} in the smaller outcome group: about ${plural(allowed, 'predictor')} at 10 events each (Peduzzi et al. 1996).`,
          ...(allowed < predictors.length ? [`${predictors.length} candidates: choose them by subject knowledge, not by p values; the first ${Math.max(1, allowed)} are filled in.`] : []),
          ...(allowed < 1 ? ['Fewer than 10 events: report unadjusted estimates only, or use Firth regression.'] : [])] });
    } else if (isNum(outCol)) {
      const allowed = Math.floor(n / 15);
      if (predictors.length) add({ id: `linear:${outCol.id}`, kind: 'linear', title: `Linear regression of ${label(outCol)}`, priority: 2,
        inputs: { y: outCol.id, predictors: predictors.slice(0, Math.max(1, allowed)) }, options: { unadjusted: 'yes' },
        reasons: [`${n} participants: about ${plural(allowed, 'predictor')} at 15 each (Harrell 2015).`, 'Check the residuals: their normality and spread against the fitted values.', ...REPEATS] });
    }
  }

  // time to event
  // the follow-up or survival time first, then any other duration
  const time = [...of('time')].sort((a, b) => FOLLOW.test(name(b)) - FOLLOW.test(name(a)))[0], event = of('event')[0];
  if (time && event) {
    add({ id: 'km', kind: 'km', title: `Kaplan–Meier of ${label(event)}${byCol ? ` by ${label(byCol)}` : ''}`, priority: 1,
      inputs: { time: time.id, event: event.id, eventLevel: eventLevelOf(d, event), ...(byCol ? { group: byCol.id } : {}) },
      reasons: [`${label(time)} with ${label(event)}: a time-to-event outcome, so censored follow-up counts (a t test on the time would not).`, ...(byCol ? ['Log-rank test between groups.'] : [])] });
    const level = eventLevelOf(d, event), events = d.rows.filter(r => String(r[event.id] ?? '').trim() === level).length;
    add({ id: 'cox', kind: 'cox', title: `Cox regression of ${label(event)}`, priority: 2, inputs: { time: time.id, event: event.id, eventLevel: level, predictors: byCol ? [byCol.id] : [] },
      reasons: [`${events} events: about ${Math.floor(events / 10)} predictors at 10 events each.`, 'The run tests proportional hazards (Schoenfeld residuals, as cox.zph) beside the hazard ratios.'] });
  }

  // matched case-control: a case or control column and a matched-set column whose sets repeat
  const caseCol = d.columns.find(c => /\b(case|control|cases|controls)\b/.test(name(c)) && levelsOf(d, c.id).length === 2 && levelsOf(d, c.id).some(v => /^case/i.test(v)));
  const setCol = d.columns.find(c => c !== caseCol && /\b(set|sets|match\w*|pair|stratum|strata)\b/.test(name(c)) && (() => { const v = d.rows.map(r => r[c.id]).filter(present); const k = new Set(v.map(String)).size; return k > 1 && k < v.length; })());
  if (caseCol && setCol) {
    // a column constant within every set is a matching variable: it cannot be estimated, so it is not offered
    const varies = c => { const first = new Map(); return d.rows.some(r => { const k = String(r[setCol.id] ?? ''), v = String(r[c.id] ?? ''); if (!first.has(k)) { first.set(k, v); return false; } return first.get(k) !== v; }); };
    const exp = [...numeric, ...groups].filter(c => c !== caseCol && c !== setCol && varies(c)).map(c => c.id), lv = levelsOf(d, caseCol.id).find(v => /^case/i.test(v));
    const sets = new Set(d.rows.map(r => r[setCol.id]).filter(present).map(String)).size;
    if (exp.length) add({ id: `clogit:${caseCol.id}`, kind: 'clogit', title: `Conditional logistic regression of ${label(caseCol)} within ${label(setCol)}`, priority: 1,
      inputs: { y: caseCol.id, event: lv, set: setCol.id, predictors: exp.slice(0, Math.max(1, Math.floor(sets / 10))) },
      reasons: [`${sets} matched sets in ${label(setCol)}: the matching is kept in the analysis, so ordinary logistic regression would be biased toward the null.`,
        'Columns constant within every set (the matching variables) cannot be estimated and are left out.'] });
  }

  // repeated measures: a subject column that repeats, with a visit column
  if (repeated && visit) for (const y of (outCol ? [outCol] : numeric).filter(isNum).slice(0, 3))
    add({ id: `repeated:${y.id}`, kind: 'repeated', runner: 'advanced', title: `Repeated measures of ${label(y)} over ${label(visit)}`, priority: 1,
      inputs: { outcome: y.id, cluster: subject.id, time: visit.id, ...(byCol ? { group: byCol.id } : {}) },
      reasons: [`${label(subject)} repeats across ${label(visit)}: measurements of one participant are correlated, so a mixed model (random intercept) rather than tests that treat them as independent.`,
        'With complete data and categorical visits, repeated-measures ANOVA or Friedman are the alternatives.'] });

  // agreement and reliability
  for (const s of stems(d.columns.filter(c => !['identifier', 'subject'].includes(roles[c.id])), 2)) {
    const nums = s.columns.filter(isNum), cats = s.columns.filter(c => !isNum(c));
    const whole = nums.length >= 3 && nums.every(c => d.rows.every(r => { const v = num(r[c.id]); return v == null || (Number.isInteger(v) && v >= 0 && v <= 10); }));
    if (whole && !/rater|observer|reader|judge/.test(s.stem)) add({ id: `cronbach:${s.stem}`, kind: 'cronbach', title: `Cronbach's alpha of ${s.stem} items`, priority: 2,
      inputs: { items: nums.map(c => c.id) }, reasons: [`${nums.length} items ${s.stem}1 to ${s.stem}${nums.length} on a short whole-number scale: internal consistency.`] });
    else if (nums.length >= 2) {
      add({ id: `icc:${s.stem}`, kind: 'icc', title: `Intraclass correlation of ${s.stem}`, priority: 2, inputs: { raters: nums.map(c => c.id) },
        reasons: [`${nums.length} measurements of the same thing (${nums.map(label).join(', ')}): agreement by ICC (two-way, absolute agreement).`] });
      if (nums.length === 2) add({ id: `ba:${s.stem}`, kind: 'bland-altman', title: `Bland–Altman of ${s.stem}`, priority: 2, inputs: { x: nums[0].id, y: nums[1].id },
        reasons: ['Two methods: the bias and limits of agreement, which a correlation cannot show.'] });
    }
    if (cats.length >= 2) add({ id: `kappa:${s.stem}`, kind: 'kappa', title: `Kappa of ${s.stem}`, priority: 2, inputs: { raters: cats.map(c => c.id) },
      options: { weights: cats.every(c => levelsOf(d, c.id).every(v => Number.isFinite(Number(v)))) ? 'quadratic' : 'none' },
      reasons: [`${cats.length} ratings of the same cases: ${cats.length === 2 ? "Cohen's" : "Fleiss'"} kappa${cats.every(c => levelsOf(d, c.id).every(v => Number.isFinite(Number(v)))) ? ', weighted, as the levels are ordered' : ''}.`] });
  }

  // several factors on one outcome: a factorial model
  const factors = groups.filter(g => g !== outCol);
  if (outCol && isNum(outCol) && factors.length >= 2) add({ id: `factorial:${outCol.id}`, kind: 'factorial', title: `Two-way ANOVA of ${label(outCol)}`, priority: 2,
    inputs: { y: outCol.id, factors: factors.slice(0, 2).map(c => c.id), covariates: numeric.filter(c => c !== outCol).slice(0, 2).map(c => c.id) },
    reasons: [`${label(factors[0])} and ${label(factors[1])} together, with their interaction${numeric.length > 1 ? ', adjusted for a numeric covariate (ANCOVA)' : ''}; Type II sums of squares, Type III beside them.`] });

  out.sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
  return { roles, proposals: out, summary: { n, columns: d.columns.length, proposals: out.length,
    text: `${n} rows, ${d.columns.length} columns: ${out.length} analyses proposed${byCol ? `, grouped by ${label(byCol)}` : ''}${outCol ? `, outcome ${label(outCol)}` : ''}.` } };
}
