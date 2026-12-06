// The advisor's reading of a change review (docs/Analysis_Advisor.md, "Change syntheses"; work queue row 70). A review that pools
// within-arm changes keeps its data in a dataset table, not in per-outcome extraction fields, so lib/analysis-catalog.mjs finds no rows
// for it. This reads the rows the primary analysis pools (lib/change-explore.mjs primaryOf, the rows Explore reads) and says, with the
// same model and the same numbers as Explore: the difference the pool could detect, its prediction interval, what each planned subgroup
// can and cannot compare, and which other fields have enough trials for a split. Items have the advisor's shape ({ id, area, title,
// status, origin, posthoc, choice, reasons }; lib/analysis-advisor.mjs adviceTag, lib/help-topics.mjs adviceFor), so the page lists
// them and the help Questions file them with no second set of numbers. Pure: reads rows and a plan, writes nothing.
//
//   changeAdviceSteps(prim, plan, { registered })   a generator that yields between the subgroup fits (each up to about 0.8 s on 130 outcomes)
//   changeAdvice(prim, plan, { registered })        the same, run to its end
//
// A subgroup the plan names (plan.subgroups; change-explore plannedSplit) is the plan's own, Registered when the plan is. What the plan
// fits beside them (its univariable and multivariable moderator models, its subgroup tests) is named as "In the plan" and not offered
// again. A field the plan does not use is only proposed and post hoc, with its trial counts and no test: a p value for a split nobody
// asked for is not offered.
import { explore, exploreColumns, splitColumns, columnLabel, levelLabel } from './change-explore.mjs';

const f2 = x => (x == null || !Number.isFinite(x) ? '' : (Math.abs(x) < 0.005 ? 0 : x).toFixed(2).replace('-', '−'));
const pT = p => (p == null || !Number.isFinite(p) ? '' : p < 0.001 ? '<0.001' : p.toFixed(3));
const ci = p => `${f2(p.est)} (${f2(p.ci_lo)} to ${f2(p.ci_hi)})`;
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// a label inside a sentence: its first letter lower-case unless the word is an acronym (DBS, ET)
const inline = label => (/^[A-Z][a-z]/.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : label);
export const CHANGE_ADVICE_ID = 'change-primary';
const POSTHOC_SPLITS = 5;    // other fields offered as a split, the best balanced first
const METAREG_TRIALS = 10;   // trials with a value before a slope is offered (Handbook 10.11.5.1, as lib/analysis-advisor.mjs)

/** What a planned subgroup's answer says, as an advice item. */
function subgroupItem(g, a, { minTrials, registered, label, name = String }) {
  const reasons = [];
  const test = a.test;   // the cited run's test when the plan fits the field as a term (change-explore explore)
  if (a.levels.length) reasons.push(`${count(a.levels.length, 'level', 'levels')} pooled: ${a.levels.map(l => `${name(l.level)} ${f2(l.pool.est)} (${count(l.k_trials, 'trial', 'trials')})`).join('; ')}.`);
  if (a.left.length) reasons.push(`Fewer than ${minTrials} trials, not pooled: ${a.left.map(l => `${name(l.level)} (${l.k_trials})`).join(', ')}.`);
  const small = a.pairs.filter(c => c.detectable != null).sort((x, y) => x.detectable - y.detectable)[0];
  if (small) reasons.push(`The smallest difference two levels could show: ${f2(small.detectable)} (${name(small.a)} and ${name(small.b)}).`);
  if (a.mixed) reasons.push(`${count(a.mixed, 'trial has', 'trials have')} outcomes in more than one level${test ? ', so no pair of levels is compared' : ', so the levels are pooled and not compared'}.`);
  if (test) reasons.push(test.as === 'term' ? 'Tested as the plan\'s meta-regression term, as the cited run tests it.' : 'Tested between the pooled levels, as Explore tests it.');
  return { id: `subgroup:${g.by}`, area: 'subgroups', title: `Subgroup by ${inline(label)}`, status: 'run', ...(g.posthoc ? { origin: 'kept', posthoc: true } : registered ? { origin: 'registered' } : {}),
    choice: test ? `CR2 HTZ F(${test.df1}, ${f2(test.df2)}) = ${f2(test.F)}, p = ${pT(test.p)}` : a.levels.length < 2 ? 'fewer than two levels to compare' : 'levels not compared',
    reasons, numbers: { test, levels: a.levels.map(l => ({ level: l.level, k_trials: l.k_trials, est: l.pool.est })), left: a.left.map(l => ({ level: l.level, k_trials: l.k_trials })) } };
}

export function* changeAdviceSteps(prim, plan = {}, { registered = false } = {}) {
  const minTrials = plan.minTrials ?? 3, items = [], name = level => levelLabel(plan, level);
  const all = explore(prim, { minTrials, plan }), pool = all.pool;
  const label = plan.titles?.primary || 'Primary change synthesis';
  if (pool.est == null) return { id: CHANGE_ADVICE_ID, label, k_trials: all.k_trials, k_outcomes: all.k_outcomes, items, summary: { text: `Not pooled: fewer than ${minTrials} trials` } };
  items.push({ id: 'power:pool', area: 'power', title: 'Detectable difference', status: 'run',
    choice: `${f2(all.detectable)} at 80% power, two-sided 5%`,
    reasons: [`The pool is ${ci(pool)} from ${count(all.k_trials, 'trial', 'trials')} and ${count(all.k_outcomes, 'outcome', 'outcomes')}.`,
      `A true change smaller than ${f2(all.detectable)} could go undetected. Observed power is not offered.`], numbers: { detectable: all.detectable, est: pool.est, lo: pool.ci_lo, hi: pool.ci_hi } });
  if (pool.pi_lo != null && pool.pi_hi != null) items.push({ id: 'heterogeneity:pool', area: 'heterogeneity', title: 'Prediction interval', status: 'run',
    choice: `${f2(pool.pi_lo)} to ${f2(pool.pi_hi)}`,
    reasons: [`Between trials τ = ${f2(Math.sqrt(Math.max(0, pool.sigma2_trial || 0)))}, between a trial's outcomes ${f2(Math.sqrt(Math.max(0, pool.sigma2_outcome || 0)))}.`,
      pool.pi_lo < 0 && pool.pi_hi > 0 ? 'The interval crosses zero: a new trial could show no change, or one in the other direction.' : 'The interval stays on one side of zero.'],
    numbers: { pi_lo: pool.pi_lo, pi_hi: pool.pi_hi } });
  const terms = plan.moderators?.terms || [], uni = new Set(plan.moderators?.univariable || terms.map(t => t?.code));
  const inPlan = new Set([...terms.map(t => t?.var), ...(plan.subgroupTests || []).map(t => t?.by)]);
  let short = 0;
  for (const g of plan.subgroups || []) {
    if (!g?.by || !prim.some(r => r[g.by] != null && r[g.by] !== '')) continue;
    yield items.length;
    const a = explore(prim, { by: g.by, minTrials, plan });
    short += a.left.length;
    items.push(subgroupItem(g, a, { minTrials, registered, label: columnLabel(g.by, plan), name }));
  }
  // what the plan already fits beside its subgroups: named, with where its tests are; never offered again as a new split
  const fitted = terms.filter(t => uni.has(t.code) && !(plan.subgroups || []).some(g => g?.by === t.var));
  if (fitted.length || (plan.moderators?.multivariable || []).length) items.push({ id: 'metareg:plan', area: 'subgroups', title: 'Meta-regression', status: 'run', origin: 'plan',
    choice: [fitted.length ? count(fitted.length, 'more univariable model', 'more univariable models') : '', (plan.moderators?.multivariable || []).length ? count(plan.moderators.multivariable.length, 'multivariable model', 'multivariable models') : ''].filter(Boolean).join(', '),
    reasons: [`In the analysis plan: ${[...new Set(fitted.map(t => t.title || columnLabel(t.var, plan)))].join('; ')}.`.replace(': .', '.'), 'Their tests are in the cited run\'s meta-regression table.'] });
  // fields the plan does not use at all: counted, never tested here
  const columns = splitColumns(exploreColumns(prim, plan)).filter(c => !c.planned && !inPlan.has(c.key));
  const balance = c => c.levels.filter(l => l.k >= minTrials).map(l => l.k).sort((x, y) => x - y);
  const splits = columns.filter(c => c.kind === 'factor' && balance(c).length >= 2)
    .sort((x, y) => (balance(y)[0] - balance(x)[0]) || x.label.localeCompare(y.label)).slice(0, POSTHOC_SPLITS);
  for (const c of splits) items.push({ id: `subgroup:posthoc:${c.key}`, area: 'subgroups', title: `Split by ${inline(c.label)}`, status: 'propose', posthoc: true,
    reasons: [`${count(balance(c).length, 'level has', 'levels have')} at least ${minTrials} trials: ${c.levels.filter(l => l.k >= minTrials).map(l => `${name(l.level)} (${l.k})`).join(', ')}.`,
      'Not in the plan: Explore answers it as exploratory.'], explore: { by: c.key } });
  const withValue = key => new Set(prim.filter(r => Number.isFinite(r[key])).map(r => r.trial)).size;
  for (const c of columns.filter(c => c.kind === 'number').map(c => ({ ...c, k: withValue(c.key) })).filter(c => c.k >= METAREG_TRIALS).sort((x, y) => y.k - x.k).slice(0, POSTHOC_SPLITS))
    items.push({ id: `metareg:${c.key}`, area: 'subgroups', title: `Slope on ${inline(c.label)}`, status: 'propose', posthoc: true,
      reasons: [`${count(c.k, 'trial has', 'trials have')} a value, at least the ${METAREG_TRIALS} a slope needs.`, 'Not in the plan: Explore tests the slope as exploratory.'], explore: { by: c.key } });
  const text = [`${count(all.k_trials, 'trial', 'trials')}, ${count(all.k_outcomes, 'outcome', 'outcomes')}`, `detectable difference ${f2(all.detectable)}`,
    ...(short ? [`${count(short, 'planned subgroup level', 'planned subgroup levels')} with fewer than ${minTrials} trials`] : [])].join('; ');
  return { id: CHANGE_ADVICE_ID, label, k_trials: all.k_trials, k_outcomes: all.k_outcomes, items, summary: { text } };
}

export function changeAdvice(prim, plan, opts) {
  const steps = changeAdviceSteps(prim, plan, opts);
  for (;;) { const step = steps.next(); if (step.done) return step.value; }
}

/** The items as Markdown, for the command line and the assistant. */
export function changeAdviceMarkdown(a) {
  const tag = i => (i.origin === 'registered' ? 'Registered' : i.origin === 'plan' ? 'In the plan' : i.origin === 'kept' ? 'Kept, post hoc' : i.posthoc ? 'Proposed, post hoc' : 'Data-driven');
  return [`**${a.label}**: ${a.summary.text}.`, '', ...a.items.map(i => `- **${i.title}**${i.choice ? `: ${i.choice}` : ''} (${tag(i)}). ${i.reasons.join(' ')}`)].join('\n');
}
