// Which analyses a meta-analysis needs, read from its data and its registered plan (the owner, 27 Nov 2026: "the app should be powerful as
// spss, should automatically detect the needed analyses"). Pure: it takes a profile of the effect rows and the plan and answers one item per
// decision (the effect measure, the model, the confidence interval, dependence, heterogeneity, subgroups, meta-regression, small-study
// effects, the detectable difference, the sensitivity sets), each with the choice, why, and where the choice came from. What else the data
// could support (more outcomes, a moderator worth extracting, a network or dose-response model) is lib/analysis-opportunities.mjs.
//
// The registered plan is never changed here. A decision the plan makes is kept as registered, even when the data would suggest another;
// the other choice is added beside it as a proposal labelled post hoc, with its reason. A decision the plan does not make is a post hoc
// proposal when a plan is registered, and a data-driven default when none is (an exploratory project). Nothing here runs a model: an item
// names the analysis and its settings, and the Analysis page or the change synthesis runs it.
//
//   adviseMeta(profile)          { facts, items, summary }
//   profile = { outcome?, kind?, measure?, rows, plan? }
//     rows: [{ study, outcome?, timepoint?, arm?, sharedControl?, yi?, vi?, values?, instrument?, direction?, design?, rob?,
//              imputedSd?, assumedR?, sdKind?, moderators?: { key: value } }]
//            `values` follows lib/effect-measures.mjs inputFields for `measure`; yi and vi, when given, are used as they are.
//     plan:  { registered: bool, source?, measure?, model?: 'random'|'fixed'|'multilevel', estimator?, ci?: 'hksj'|'wald'|'t-cr2',
//              rho?, robust?: bool, rare?, subgroups?: [key], metaRegression?: [key], smallStudy?: bool, sensitivity?: [id], mdd?: bool }
//   item  = { id, area, title, status: 'run'|'propose'|'not-applicable', origin: 'registered'|'data'|'post-hoc'|'kept' (a post hoc analysis the plan keeps), posthoc, choice, settings?,
//             reasons: [text], conflict?: { registered, suggested } }
//
// The rules and their sources are in docs/Analysis_Advisor.md. Thresholds: 10 studies for small-study tests (Sterne et al. 2011) and per
// meta-regression covariate (Cochrane Handbook 10.11.5.1); 2 studies per subgroup level, 4 for a stable one; CR2 with Satterthwaite df and
// a warning below 4 df (Tipton 2015); Hartung–Knapp–Sidik–Jonkman intervals (IntHout et al. 2014); a 1% event rate for rare events.
import { escalcRow } from './meta-escalc.mjs';
import { lib_effect_measures$measureOf as measureOf } from "../boot.mjs";
import { meanPower } from './power.mjs';

export const SMALL_STUDY_K = 10;
export const META_REG_PER_COVARIATE = 10;
export const SUBGROUP_MIN = 2;
export const SUBGROUP_STABLE = 4;
export const CR2_MIN_DF = 4;
export const RARE_RATE = 0.01;
export const CHE_RHO = 0.6;
export const CHE_RHO_RANGE = [0.4, 0.8];
export const ASSUMED_R_RANGE = [0.3, 0.7];

const uniq = a => [...new Set(a)];
const fin = x => typeof x === 'number' && Number.isFinite(x);
export const present = v => v != null && String(v).trim() !== '';
export { lib_dates$plural as plural } from "../boot.mjs";
import { lib_dates$plural as plural } from "../boot.mjs";

// ---- what the rows are ------------------------------------------------------------------------------------------------------------
/** The family of the rows: the profile's own, the measure's, else read from the inputs a row carries. */
export function kindOf(profile) {
  if (profile.kind) return profile.kind;
  if (profile.measure) return measureOf(profile.measure).family;
  const r = profile.rows?.[0] || {};
  if ('e1' in r && 'e2' in r) return 'binary';
  if ('m1' in r && 'm2' in r) return 'continuous';
  if ('pre' in r && 'post' in r) return 'change';
  if ('x' in r && 'ni' in r) return 'proportion';
  if ('r' in r && 'ni' in r) return 'correlation';
  if ('est' in r && 'lo' in r) return 'generic';
  return 'reported';
}

/** The inputs of a row in inputFields order for a measure of its family. */
function valuesOf(r, kind) {
  if (Array.isArray(r.values)) return r.values;
  if (kind === 'binary') return [r.e1, r.n1, r.e2, r.n2];
  if (kind === 'continuous') return [r.m1, r.sd1, r.n1, r.m2, r.sd2, r.n2];
  if (kind === 'change') return [r.ni, r.pre, r.post, r.sd, r.r];
  if (kind === 'proportion') return [r.x, r.ni];
  if (kind === 'correlation') return [r.r, r.ni];
  if (kind === 'generic') return [r.est, r.lo, r.hi];
  return null;
}

/** Each row with yi and vi on the measure's scale (given, else from escalc); rows that give neither are returned apart. */
export function effectsOf(profile, measure) {
  const kind = kindOf(profile), out = [], unusable = [];
  for (const r of profile.rows || []) {
    if (fin(r.yi) && fin(r.vi) && r.vi > 0) { out.push({ ...r }); continue; }
    const v = valuesOf(r, kind), e = v && v.every(x => present(x)) && measure ? escalcRow(measure, v) : null;
    if (e && fin(e.yi) && fin(e.vi) && e.vi > 0) out.push({ ...r, yi: e.yi * (r.direction === -1 && kind !== 'binary' ? -1 : 1), vi: e.vi });
    else unusable.push(r);
  }
  return { rows: out, unusable };
}

/** The structural facts every rule reads. */
export function factsOf(profile) {
  const rows = profile.rows || [], kind = kindOf(profile);
  const studies = uniq(rows.map(r => String(r.study)));
  const per = {};
  for (const r of rows) per[String(r.study)] = (per[String(r.study)] || 0) + 1;
  const rob = uniq(rows.map(r => r.rob).filter(present));
  let zeroCell = 0, doubleZero = 0, events = 0, total = 0;
  if (kind === 'binary') for (const r of rows) {
    const [a, n1, c, n2] = valuesOf(r, kind).map(Number);
    if (![a, n1, c, n2].every(Number.isFinite)) continue;
    events += a + c; total += n1 + n2;
    if (a === 0 || c === 0 || a === n1 || c === n2) zeroCell++;
    if ((a === 0 && c === 0) || (a === n1 && c === n2)) doubleZero++;
  }
  let extremeProportion = 0;
  if (kind === 'proportion') for (const r of rows) { const [x, n] = valuesOf(r, kind).map(Number); if (x === 0 || x === n) extremeProportion++; }
  return { kind, k: studies.length, effects: rows.length, studies, perStudy: per, maxPerStudy: Math.max(0, ...Object.values(per)),
    dependent: studies.filter(s => per[s] > 1).length,
    // several effects of a study from separate arms (different participants) have independent sampling errors; from the same
    // participants (outcomes, timepoints, a shared control) they correlate
    armsOnly: studies.filter(s => per[s] > 1).length > 0 && studies.filter(s => per[s] > 1).every(s => {
      const rs = rows.filter(r => String(r.study) === s), arms = rs.map(r => r.arm);
      return arms.every(present) && new Set(arms.map(String)).size === rs.length && !rs.some(r => present(r.sharedControl));
    }),
    instruments: uniq(rows.map(r => r.instrument).filter(present)), directions: uniq(rows.map(r => r.direction).filter(d => d === 1 || d === -1)),
    designs: uniq(rows.map(r => r.design || 'parallel')), rob, sharedControl: rows.some(r => present(r.sharedControl)),
    moderatorKeys: uniq(rows.flatMap(r => Object.keys(r.moderators || {}))),
    outcomes: uniq(rows.map(r => r.outcome).filter(present)), timepoints: uniq(rows.map(r => r.timepoint).filter(present)),
    imputedSd: rows.filter(r => r.imputedSd).length, assumedR: rows.filter(r => r.assumedR).length,
    zeroCell, doubleZero, eventRate: total ? events / total : null, extremeProportion };
}

// ---- the plan ---------------------------------------------------------------------------------------------------------------------
const planned = (plan, key) => !!plan && plan[key] != null && !(Array.isArray(plan[key]) && !plan[key].length);
const choiceText = c => (Array.isArray(c) ? c.join(', ') : c && typeof c === 'object' ? JSON.stringify(c) : String(c));
const na = (id, area, title, reasons) => ({ id, area, title, status: 'not-applicable', origin: 'data', posthoc: false, choice: null, reasons });
export const POST_HOC = 'Not in the registered plan: report as post hoc.';

/**
 * One decision as items: the registered choice kept (and a post hoc alternative when the data suggest another), else the data's choice,
 * a post hoc proposal when a plan is registered and a default when none is.
 */
function decide({ id, area, title, plan, key, suggested, reasons, settings, same = (a, b) => a === b, alternative = true }) {
  const reg = !!plan?.registered;
  if (planned(plan, key)) {
    const choice = plan[key];
    const items = [{ id, area, title, status: 'run', origin: 'registered', posthoc: false, choice, settings: settings?.(choice),
      reasons: [`Registered plan${plan.source ? ` (${plan.source})` : ''}: ${choiceText(choice)}.`] }];
    if (suggested != null && alternative && !same(choice, suggested)) items.push({ id: `${id}:alt`, area, title: `${title}, alternative`, status: 'propose',
      origin: 'post-hoc', posthoc: true, choice: suggested, settings: settings?.(suggested), reasons: [...reasons, 'Beside the registered analysis, never instead of it.'],
      conflict: { registered: choice, suggested } });
    return items;
  }
  if (suggested == null) return [];
  return [{ id, area, title, status: reg ? 'propose' : 'run', origin: reg ? 'post-hoc' : 'data', posthoc: reg, choice: suggested,
    settings: settings?.(suggested), reasons: reg ? [...reasons, POST_HOC] : reasons }];
}
/** An item the data call for, whose plan entry is a flag or a list membership. */
function flagged({ id, area, title, plan, isReg, applies, choice, reasons, settings, regReason }) {
  const reg = !!plan?.registered;
  if (!applies) return na(id, area, title, [...reasons, ...(isReg ? [regReason || 'Registered: report it as not done, and why.'] : [])]);
  return { id, area, title, status: isReg || !reg ? 'run' : 'propose', origin: isReg ? 'registered' : reg ? 'post-hoc' : 'data', posthoc: !isReg && reg,
    choice, settings, reasons: !isReg && reg ? [...reasons, POST_HOC] : reasons };
}

// ---- the rules --------------------------------------------------------------------------------------------------------------------
/** The effect measure the data call for, with why. */
export function suggestMeasure(f, profile = {}) {
  if (f.kind === 'binary') {
    if (f.designs.includes('case-control')) return ['OR', ['Case-control studies estimate odds ratios only.']];
    if (f.eventRate != null && f.eventRate < RARE_RATE) return ['OR', [`Events are rare (${(100 * f.eventRate).toFixed(2)}% overall): an odds ratio by Mantel–Haenszel or Peto, which need no continuity correction.`]];
    return ['RR', ['Binary outcome from trials or cohorts: a risk ratio reads more easily than an odds ratio and is as consistent (Cochrane Handbook 6.4.1).']];
  }
  if (f.kind === 'continuous') {
    if (f.instruments.length > 1) return ['SMD', [`${f.instruments.length} instruments measure the outcome (${f.instruments.join(', ')}): a standardized mean difference (Hedges' g) puts them on one scale.`]];
    return ['MD', [f.instruments.length ? `Every study uses ${f.instruments[0]}: a mean difference keeps its units.` : 'One scale: a mean difference keeps its units.']];
  }
  if (f.kind === 'change') return [profile.rows?.some(r => r.sdKind === 'change') ? 'SMCC' : 'SMCR', ['Within-arm change: a standardized mean change by the baseline SD (Becker 1988), comparable across instruments.']];
  if (f.kind === 'proportion') return ['PR', [f.extremeProportion ? `${plural(f.extremeProportion, 'study', 'studies')} report 0% or 100%: the logit, fitted best as a binomial–normal GLMM (Stijnen et al. 2010).` : 'Single-group proportions: the logit transformation.']];
  if (f.kind === 'correlation') return ['COR', ["Correlations: Fisher's z, back-transformed to r."]];
  if (f.kind === 'generic') return ['HR', ['Reported ratios with confidence intervals: the log ratio by generic inverse variance.']];
  return [profile.measure || null, ['Reported estimates with standard errors: generic inverse variance.']];
}

/** Every item for a profile. */
export function adviseMeta(profile) {
  const plan = profile.plan || null, rows = profile.rows || [];
  const f = factsOf(profile), items = [];
  if (f.k === 0) return { facts: f, items: [na('pool', 'model', 'Pooled estimate', ['No study has usable data yet.'])], summary: summaryOf([], f, plan) };

  // effect measure (RR and OR are both sound for binary data: a registered one of them is not second-guessed unless events are rare)
  const [mSuggest, mWhy] = suggestMeasure(f, profile);
  items.push(...decide({ id: 'measure', area: 'measure', title: 'Effect measure', plan, key: 'measure', suggested: mSuggest, reasons: mWhy,
    alternative: !(f.kind === 'binary' && ['RR', 'OR'].includes(plan?.measure) && !(f.eventRate < RARE_RATE)) }));
  const measure = planned(plan, 'measure') ? plan.measure : mSuggest;
  if (f.directions.length > 1)
    items.push({ id: 'direction', area: 'measure', title: 'Direction of scales', status: 'run', origin: 'data', posthoc: false, choice: 'align',
      reasons: ['Some instruments score improvement as higher and others as lower: signs are aligned before pooling (a correction, not an analysis choice).'] });

  if (f.k === 1) {
    items.push(na('pool', 'model', 'Pooled estimate', ['One study: report its estimate; there is nothing to pool.']));
    return { facts: f, items, summary: summaryOf(items, f, plan) };
  }

  // model and dependence
  const multi = f.maxPerStudy > 1;
  const modelWhy = multi
    ? [`${plural(f.dependent, 'study', 'studies')} give more than one effect (up to ${f.maxPerStudy}): effects nested in studies (a three-level model), so no study counts as several.`]
    : ['Studies differ in populations and methods: a random-effects model, chosen before the data and not from I².'];
  items.push(...decide({ id: 'model', area: 'model', title: 'Model', plan, key: 'model', suggested: multi ? 'multilevel' : 'random', reasons: modelWhy,
    settings: m => ({ model: m, estimator: plan?.estimator || 'REML' }),
    // on independent effects a registered fixed or random model stands: the choice between them is not made from the data
    same: (a, b) => a === b || (!multi && ['random', 'fixed'].includes(a)) }));
  const correlated = multi && !f.armsOnly;
  if (multi && f.armsOnly) items.push({ id: 'arms', area: 'dependence', title: 'Several arms per study', status: 'run', origin: 'data', posthoc: false, choice: 'rho-0',
    reasons: ['The effects of a study come from separate arms, so their sampling errors are independent (ρ = 0); the study level of the model carries what the arms share.'] });
  if (correlated) {
    items.push(...decide({ id: 'che', area: 'dependence', title: 'Correlated effects (CHE working model)', plan, key: 'rho', suggested: CHE_RHO,
      reasons: [`Effects of one study share participants, so their sampling errors correlate: a CHE working model with ρ = ${CHE_RHO} (Pustejovsky and Tipton 2022), varied in sensitivity.`],
      settings: r => ({ rho: r }), alternative: false }));
    items.push(...decide({ id: 'robust', area: 'dependence', title: 'Cluster-robust inference (CR2)', plan, key: 'robust', suggested: true,
      reasons: [`Robust variance estimation (CR2, Satterthwaite df) keeps inference valid when the working model is wrong; ${plural(f.k, 'cluster')}.`,
        ...(f.k <= CR2_MIN_DF + 1 ? [`Few clusters: the CR2 df may fall below ${CR2_MIN_DF}, where its tests are unreliable; read the model-based result beside it.`] : [])],
      settings: v => (v ? { vcov: 'CR2', df: 'Satterthwaite', cluster: 'study' } : null) }));
  }
  if (f.sharedControl)
    items.push({ id: 'shared-control', area: 'dependence', title: 'Multi-arm studies', status: 'run', origin: 'data', posthoc: false, choice: multi ? 'che' : 'split-control',
      reasons: ['A control arm is compared with several arms: ' + (multi ? 'the CHE model with the study as cluster accounts for the shared arm.'
        : 'split the shared control group (Cochrane Handbook 23.3.4) or combine the arms.')] });

  // interval
  const few = f.k < 5;
  items.push(...decide({ id: 'ci', area: 'model', title: 'Confidence interval', plan, key: 'ci', suggested: correlated ? 't-cr2' : 'hksj',
    reasons: correlated ? ['t-based intervals on the CR2 Satterthwaite df.']
      : [`Hartung–Knapp–Sidik–Jonkman intervals keep their coverage with few studies, where Wald intervals are too narrow (IntHout et al. 2014)${few ? `; with ${f.k} studies this matters most` : ''}.`] }));
  if (few) items.push({ id: 'few-studies', area: 'model', title: 'Few studies', status: 'run', origin: 'data', posthoc: false, choice: 'caution',
    reasons: [`${f.k} studies: τ² is imprecise and the random-effects weights unstable. Report τ² with its interval and read the fixed-effect estimate beside it.`] });

  // rare events
  if (f.kind === 'binary' && (f.zeroCell || (f.eventRate != null && f.eventRate < RARE_RATE)))
    items.push(flagged({ id: 'rare', area: 'model', title: 'Rare or zero events', plan, isReg: planned(plan, 'rare'), applies: true, choice: 'mh-no-cc',
      settings: { primary: 'Mantel–Haenszel without continuity correction', sensitivity: ['Peto odds ratio', 'binomial–normal GLMM'] },
      reasons: [`${plural(f.zeroCell, 'study', 'studies')} with a zero cell${f.doubleZero ? `, ${f.doubleZero} with none in either arm (no information on a ratio; kept for a risk difference)` : ''}.`,
        'Continuity corrections bias a pooled ratio (Sweeting et al. 2004).'] }));

  // heterogeneity
  items.push({ id: 'heterogeneity', area: 'heterogeneity', title: 'Heterogeneity', status: 'run', origin: 'data', posthoc: false,
    choice: f.k >= 3 ? 'tau2, I2, Q, prediction interval' : 'tau2, I2, Q',
    reasons: [f.k >= 3 ? 'τ² with its interval, I² and Q, and a 95% prediction interval, the range of effects expected in a new setting (Riley et al. 2011).' : 'Two studies: no prediction interval.',
      ...(multi ? ['Within- and between-study variance reported separately.'] : [])] });

  // subgroups and meta-regression
  const regSub = plan?.subgroups || [], regReg = plan?.metaRegression || [];
  for (const key of uniq([...regSub, ...regReg, ...f.moderatorKeys])) {
    const lv = moderatorLevels(rows, key), levels = Object.keys(lv);
    const coded = new Set(rows.filter(r => present(r.moderators?.[key])).map(r => String(r.study))).size;
    if (regReg.includes(key) || (!regSub.includes(key) && isNumericModerator(rows, key) && levels.length > 5)) {
      const ok = coded >= META_REG_PER_COVARIATE, isReg = regReg.includes(key);
      if (!ok && !isReg) continue;
      items.push(flagged({ id: `metareg:${key}`, area: 'subgroups', title: `Meta-regression on ${key}`, plan, isReg, applies: coded >= 3, choice: 'meta-regression',
        reasons: [ok ? `${coded} studies give ${key}: enough for one covariate (10 per covariate).`
          : `${coded} studies give ${key}, fewer than ${META_REG_PER_COVARIATE}: underpowered${isReg ? '; registered, so it runs and is read as exploratory' : ''}.`,
          ...(multi ? ['Slope tested with CR2.'] : [])] }));
      continue;
    }
    const isReg = regSub.includes(key), usable = levels.filter(v => lv[v] >= SUBGROUP_MIN), stable = levels.every(v => lv[v] >= SUBGROUP_STABLE);
    const ok = usable.length >= 2;
    if (!isReg && !(ok && f.k >= SMALL_STUDY_K)) continue;
    const reasons = [levels.length ? `Levels: ${levels.map(v => `${v} (${plural(lv[v], 'study', 'studies')})`).join(', ')}.` : `No study gives ${key}.`];
    if (ok && !stable) reasons.push(`A level with fewer than ${SUBGROUP_STABLE} studies gives an unstable estimate; judge the difference by the test for subgroup differences, not by overlapping intervals.`);
    if (ok && multi) reasons.push('The test for subgroup differences uses CR2.');
    if (!isReg && ok) reasons.push('Hypothesis-generating.');
    items.push(flagged({ id: `subgroup:${key}`, area: 'subgroups', title: `Subgroups by ${key}`, plan, isReg, applies: ok, choice: 'subgroup', reasons,
      regReason: `Registered, but fewer than two levels have ${SUBGROUP_MIN} studies: report it as not estimable.` }));
  }

  // small-study effects
  const regSmall = planned(plan, 'smallStudy') && plan.smallStudy !== false;
  const test = f.kind === 'binary' ? (measure === 'OR' ? 'Harbord' : 'Peters') : ['SMD', 'SMCR', 'SMCC'].includes(measure) ? 'Egger, n-based precision' : 'Egger';
  items.push(flagged({ id: 'small-study', area: 'small-study', title: 'Small-study effects', plan, isReg: regSmall, applies: f.k >= SMALL_STUDY_K,
    choice: { test, funnel: true, multilevel: multi },
    reasons: f.k < SMALL_STUDY_K ? [`${f.k} studies: fewer than ${SMALL_STUDY_K}, so a funnel test cannot tell asymmetry from chance (Sterne et al. 2011).`]
      : [`${f.k} studies: enough for a funnel plot and a test (at least ${SMALL_STUDY_K}; Sterne et al. 2011).`,
        ...(f.kind === 'binary' ? [`${test}'s test: Egger's is biased for ratio measures of binary data.`] : []),
        ...(test === 'Egger, n-based precision' ? ['The SE of a standardized difference depends on the estimate; n-based precision avoids that (Pustejovsky and Rodgers 2019).'] : []),
        ...(multi ? ['Egger with the SE as a moderator of the multilevel model, CR2 tests (Rodgers and Pustejovsky 2021).'] : []),
        'A significant test is a reason to look at the studies, not proof of publication bias.'] }));

  // detectable difference
  const mdd = detectable(profile, measure, f.armsOnly ? 0 : plan?.rho ?? CHE_RHO);
  if (mdd) items.push(flagged({ id: 'mdd', area: 'power', title: 'Detectable difference', plan, isReg: planned(plan, 'mdd') && plan.mdd !== false, applies: true, choice: mdd,
    reasons: ['The smallest true effect these studies detect with 80% power at α 0.05, with no, low, moderate and high τ² (Hedges and Pigott 2001).',
      'Power computed from the observed effect only restates the p-value, so it is not offered.', ...(correlated ? [`Effects of a study averaged first with ρ = ${plan?.rho ?? CHE_RHO}.`] : [])] }));

  // sensitivity sets
  const regSens = new Set(plan?.sensitivity || []);
  const sens = (id, title, applies, reasons, settings) => {
    if (!applies && !regSens.has(id)) return;
    items.push(flagged({ id: `sens:${id}`, area: 'sensitivity', title, plan, isReg: regSens.has(id), applies, choice: id, settings, reasons: applies ? reasons : [],
      regReason: 'Registered, but the data give nothing to vary.' }));
  };
  sens('leave-one-out', 'Leave one study out', f.k >= 3, ["Whether one study drives the estimate, with influence diagnostics (Cook's distance, studentized residuals; Viechtbauer and Cheung 2010)."]);
  sens('high-rob', 'Excluding high risk of bias', f.rob.includes('high') && f.rob.some(r => r !== 'high'), [`${plural(rows.filter(r => r.rob === 'high').length, 'effect')} at high risk of bias.`]);
  sens('imputed-sd', 'Excluding imputed SDs', f.imputedSd > 0, [`${plural(f.imputedSd, 'effect')} use an imputed SD.`]);
  sens('assumed-r', 'Pre–post correlation varied', f.assumedR > 0, [`${plural(f.assumedR, 'effect')} use an assumed pre–post correlation; varied over ${ASSUMED_R_RANGE.join(' and ')}.`], { r: ASSUMED_R_RANGE });
  sens('che-rho', 'CHE ρ varied', correlated, [`The working correlation is assumed; varied over ${CHE_RHO_RANGE.join(' and ')}.`], { rho: CHE_RHO_RANGE });
  sens('design', 'Excluding crossover and cluster trials', f.designs.some(d => d === 'crossover' || d === 'cluster'),
    [`Designs: ${f.designs.join(', ')}. Crossover and cluster trials need a within-person correlation or a design effect; the estimate without them shows whether that matters.`]);
  sens('one-per-study', 'One effect per study', multi, ['The primary (else first) effect of each study: a check on the multilevel model that needs no assumed correlation.']);
  sens('fixed-effect', 'Fixed-effect model', few, ['With few studies the fixed-effect estimate is read beside the random-effects one.']);
  for (const id of regSens) if (!items.some(i => i.id === `sens:${id}`)) items.push({ id: `sens:${id}`, area: 'sensitivity', title: `Sensitivity: ${id}`, status: 'run',
    origin: 'registered', posthoc: false, choice: id, reasons: ['Registered sensitivity analysis: runs as planned.'] });

  return { facts: f, items, summary: summaryOf(items, f, plan) };
}

/** Studies per level of a moderator. */
export function moderatorLevels(rows, key) {
  const by = {};
  for (const r of rows) { const v = r.moderators?.[key]; if (!present(v)) continue; (by[v] ||= new Set()).add(String(r.study)); }
  return Object.fromEntries(Object.entries(by).map(([v, s]) => [v, s.size]));
}
export const isNumericModerator = (rows, key) => rows.some(r => present(r.moderators?.[key])) && rows.every(r => !present(r.moderators?.[key]) || fin(Number(r.moderators[key])));

// ---- detectable difference --------------------------------------------------------------------------------------------------------
/** The variance of each study's mean effect: one effect as it is, several averaged under a compound-symmetric correlation ρ. */
export function studyVariances(rows, rho = CHE_RHO) {
  const by = new Map();
  for (const r of rows) { if (!fin(r.vi)) continue; const k = String(r.study); if (!by.has(k)) by.set(k, []); by.get(k).push(r.vi); }
  return [...by.values()].map(v => { const m = v.length, vbar = v.reduce((a, b) => a + b, 0) / m; return (vbar / m) * (1 + (m - 1) * rho); });
}
// Power depends on θ only through λ = θ/√v• (lib/power.mjs meanPower), so the detectable θ is λ*·√v•, with λ* found once per α and
// target by bisection on meanPower itself (2.8016 for α 0.05 and 80%). One meanPower call costs a normal quantile by bisection, so this
// keeps a planner over many outcomes and scenarios fast (27 Nov 2026: 15 ms per difference by bisection on θ, 0.002 ms this way).
const LAMBDA = new Map();
export function lambdaStar(alpha = 0.05, target = 0.8) {
  const key = `${alpha}|${target}`;
  if (!LAMBDA.has(key)) {
    let lo = 0, hi = 1;
    while (meanPower({ theta: hi, vi: [1], alpha }).power < target) hi *= 2;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (meanPower({ theta: mid, vi: [1], alpha }).power < target) lo = mid; else hi = mid; }
    LAMBDA.set(key, hi);
  }
  return LAMBDA.get(key);
}
/** The smallest θ the inverse-variance test detects with power `target`, for study variances `vi` and between-study variance τ². */
export function minimumDetectable(vi, { tau2 = 0, alpha = 0.05, target = 0.8 } = {}) {
  if (!vi.length || !vi.every(v => fin(v) && v + tau2 > 0)) return null;
  return lambdaStar(alpha, target) * Math.sqrt(1 / vi.reduce((s, v) => s + 1 / (v + tau2), 0));
}
/** τ² = 0, v̄/3, v̄ and 3v̄: Hedges and Pigott's (2001) none, low, moderate and high, for study variances `vs`. */
export const tau2Scenarios = vs => { const vbar = vs.reduce((a, b) => a + b, 0) / vs.length; return { none: 0, low: vbar / 3, moderate: vbar, high: 3 * vbar }; };
/** The detectable differences for the four τ² scenarios, on the analysis scale (and as ratios for a ratio measure). */
export function detectableFrom(vs, measure, tau2 = tau2Scenarios(vs)) {
  if (vs.length < 2) return null;
  const d = Object.fromEntries(Object.entries(tau2).map(([k, t]) => [k, minimumDetectable(vs, { tau2: t })]));
  const m = measure ? measureOf(measure) : null;
  return { measure: measure || null, scale: m?.ratio ? 'log' : 'analysis', studies: vs.length, tau2, ...d,
    ...(m?.ratio ? { ratio: Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Math.exp(v)])) } : {}) };
}
export function detectable(profile, measure, rho = CHE_RHO) {
  return detectableFrom(studyVariances(effectsOf(profile, measure).rows, rho), measure);
}

// ---- summary ----------------------------------------------------------------------------------------------------------------------
function summaryOf(items, f, plan) {
  const count = s => items.filter(i => i.status === s).length;
  return { registered: !!plan?.registered, run: count('run'), propose: count('propose'), notApplicable: count('not-applicable'),
    posthoc: items.filter(i => i.posthoc).length, conflicts: items.filter(i => i.conflict).length,
    text: `${plural(f.k, 'study', 'studies')}, ${plural(f.effects, 'effect')}: ${count('run')} to run, ${count('propose')} proposed${items.some(i => i.posthoc) ? ' (post hoc)' : ''}, ${count('not-applicable')} not applicable.` };
}

/** How an item is labelled wherever it is shown. */
import { adviceTag } from './advice-tag.mjs';
export { adviceTag };

/** The items as Markdown: what runs, what is proposed, and why. */
export function adviceMarkdown({ items, summary }) {
  const n = x => (x == null ? '—' : x.toFixed(2));
  const show = c => (c == null ? '' : c.moderate != null ? `: ${c.ratio ? `ratio ${n(c.ratio.moderate)}` : n(c.moderate)} at moderate τ² (none ${n(c.ratio?.none ?? c.none)}, high ${n(c.ratio?.high ?? c.high)})`
    : c.test ? `: ${c.test}` : typeof c === 'object' ? '' : `: ${c}`);
  return [summary.text, '', ...items.map(i => `- **${i.title}** (${adviceTag(i)})${show(i.choice)}. ${i.reasons.join(' ')}`)].join('\n');
}
