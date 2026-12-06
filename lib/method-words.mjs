// The method of a result in words (the owner, 30 Nov 2026: every result says the exact analysis and test, after "F(2, 33.73)" could not
// be read). One short line for under a result, a table or a figure, and its detail with the references for a hover or the Details pane.
// Made at read time from what the result itself holds (its structure, note, df, the statistics it carries, the answer's test kind), never
// from a title and never typed per project, so a model that fell back (fewer than three classes, the outcome level dropped, CR2 singular)
// says what it did. Pure (lib/text.mjs only) and outside the fit's code (app/fit-code.mjs): a wording edit does not fit the syntheses again.
//   { line, detail, refs: [key] } — `methodText(m)` the line, `methodTitle(m)` the hover, `methodHtml(m)` a quiet paragraph.

import { lib_text$esc as esc } from "../boot.mjs";

/** The references the lines cite, by key. */
export const METHOD_REFS = Object.freeze({
  reml: 'Viechtbauer W. Bias and efficiency of meta-analytic variance estimators in the random-effects model. J Educ Behav Stat 2005;30:261–93.',
  multilevel: 'Konstantopoulos S. Fixed effects and variance components estimation in three-level meta-analysis. Res Synth Methods 2011;2:61–76.',
  cr2: 'Tipton E, Pustejovsky JE. Small-sample adjustments for tests of moderators and model fit using robust variance estimation in meta-regression. J Educ Behav Stat 2015;40:604–34.',
  htz: 'Pustejovsky JE, Tipton E. Small-sample methods for cluster-robust variance estimation and hypothesis testing in fixed effects models. J Bus Econ Stat 2018;36:672–83.',
  che: 'Pustejovsky JE, Tipton E. Meta-analysis with robust variance estimation: expanding the range of working models. Prev Sci 2022;23:425–38.',
  kh: 'Hartung J, Knapp G. A refined method for the meta-analysis of controlled clinical trials with binary outcome. Stat Med 2001;20:3875–89.',
  holm: 'Holm S. A simple sequentially rejective multiple test procedure. Scand J Stat 1979;6:65–70.',
  egger: 'Egger M, Davey Smith G, Schneider M, Minder C. Bias in meta-analysis detected by a simple, graphical test. BMJ 1997;315:629–34.',
  eggerml: 'Rodgers MA, Pustejovsky JE. Evaluating meta-analytic methods to detect selective reporting in the presence of dependent effect sizes. Psychol Methods 2021;26:141–60.',
  glmm: 'Stijnen T, Hamza TH, Özdemir P. Random effects meta-analysis of event outcome in the framework of the generalized linear mixed model. Stat Med 2010;29:3046–67.',
  fieller: 'Fieller EC. Some problems in interval estimation. J R Stat Soc B 1954;16:175–85.',
  permutation: 'Higgins JPT, Thompson SG. Controlling the risk of spurious findings from meta-regression. Stat Med 2004;23:1663–82.',
  influence: 'Viechtbauer W, Cheung MWL. Outlier and influence diagnostics for meta-analysis. Res Synth Methods 2010;1:112–25.',
  cumulative: 'Lau J, Antman EM, Jimenez-Silva J, et al. Cumulative meta-analysis of therapeutic trials for myocardial infarction. N Engl J Med 1992;327:248–54.',
  bootstrap: 'Efron B, Tibshirani RJ. An introduction to the bootstrap. New York: Chapman & Hall; 1993.',
  grade: 'Guyatt GH, Oxman AD, Vist GE, et al. GRADE: an emerging consensus on rating quality of evidence and strength of recommendations. BMJ 2008;336:924–6.',
});

const m = (line, detail, refs = []) => ({ line, detail: detail || line, refs: [...new Set(refs)] });
const join = (...xs) => xs.filter(Boolean).join('; ');
const cap = t => (t ? t[0].toUpperCase() + t.slice(1) : t);
const str = x => String(x ?? '');

// ---- the primary model: robustPool (lib/change-synthesis.mjs) ----------------------------------------------------------------------
/** Where a pool's levels are, read from its `structure` as robustPool set it (a fallback is said as it happened). */
function levelsOf(structure) {
  const s = str(structure);
  if (/^class$/.test(s)) return ['outcomes in trials in indication classes', ''];
  if (/class level not fitted/.test(s)) return ['outcomes in trials', 'the class level was not fitted (fewer than 3 classes)'];
  if (/outcome level dropped/.test(s)) return ['trials only', 'the outcome level was dropped (the three-level fit failed)'];
  if (/two-level/.test(s)) return ['one effect per trial', ''];
  return ['outcomes in trials', ''];
}
const cheOf = p => { const x = p?.che ?? (/ρ = ([\d.]+)/.exec(str(p?.note))?.[1]); return x == null || x === '' ? null : Number(x); };

/**
 * A multilevel pool (robustPool's result, or a row that keeps its `structure` and `note`): REML, its levels, and the variance its CI is
 * on (CR2 with Satterthwaite df by trial or by class, or the model's own when CR2 was singular).
 */
export function poolMethod(p = {}) {
  const [levels, fell] = levelsOf(p.structure), note = str(p.note), che = cheOf(p);
  const notPooled = p.est === null && /not pooled|fewer than/i.test(note);
  const byClass = /by indication class/.test(note) || str(p.structure) === 'class';
  const modelOnly = /CR2 not computable/.test(note);
  const se = modelOnly ? 'model-based SE (CR2 singular)' : `CR2 robust SE by ${byClass ? 'indication class' : 'trial'} (Satterthwaite df)`;
  const line = join(`Multilevel random-effects model (REML), ${levels}${che != null ? `, CHE working model (ρ = ${che})` : ''}`, se);
  const detail = [`${cap(line)}.`,
    'The 95% CI uses the t distribution on the CR2 Satterthwaite df; the prediction interval adds the summed variance components.',
    fell ? `Here ${fell}.` : '', notPooled ? 'Not pooled: fewer trials than the plan’s minimum.' : ''].filter(Boolean).join(' ');
  return m(line, detail, ['reml', 'multilevel', ...(modelOnly ? [] : ['cr2']), ...(che != null ? ['che'] : [])]);
}

/** One effect per trial (aggregatedPool): compound symmetry at ρ, then REML with Knapp–Hartung. */
export const aggregatedMethod = (rho = 0.5) => m(`One aggregated effect per trial (ρ = ${rho}); random-effects model (REML), Knapp–Hartung CI`,
  `Each trial's outcomes are combined by inverse-variance weights under compound symmetry with ρ = ${rho} (metafor aggregate), then pooled by a two-level random-effects model (REML) with the Knapp–Hartung t interval.`, ['reml', 'kh']);

// ---- tests ---------------------------------------------------------------------------------------------------------------------------
/** The CR2 Wald test of several coefficients with the HTZ F (cr2Wald), with the constraints it could test when fewer than asked. */
export function htzTest({ used = null, asked = null } = {}) {
  const part = used != null && asked != null && used < asked ? ` on ${used} of ${asked} constraints (a level with one trial has no CR2 variance)` : '';
  return m(`CR2 robust Wald test (HTZ F)${part}`,
    `Wald test of the coefficients with the CR2 cluster-robust variance by trial and the Hotelling T² approximation (HTZ): F(q, η − q + 1), where η is estimated from the CR2 working model${part}.`, ['cr2', 'htz']);
}

/** A subgroup question: each level pooled by the primary model, the levels compared by the multilevel meta-regression's CR2 HTZ F. */
export function subgroupMethod(pool = {}, test = null, { holmLevels = false, pairs = false } = {}) {
  const pm = poolMethod(pool), parts = [pm.line];
  if (test) parts.push(`groups compared by meta-regression, ${htzTest(test).line}${test.as === 'term' ? ', every level of the cited run' : test.as === 'levels' ? ', pooled groups only' : ''}`);
  if (holmLevels) parts.push('Holm-adjusted p against no change');
  if (pairs) parts.push('Holm-adjusted pairwise contrasts (CR2 SE, Satterthwaite df)');
  const line = join(...parts);
  return m(line, [pm.detail, test ? htzTest(test).detail : '', test?.as === 'term' ? 'The test is the cited run’s: every level in the model, the plan’s reference level.' : test?.as === 'levels' ? 'The test is between the levels pooled here: levels with too few trials are left out of the model.' : '',
    pairs ? pairwiseMethod().detail : ''].filter(Boolean).join(' '), [...pm.refs, ...(test ? ['htz'] : []), ...(holmLevels || pairs ? ['holm'] : [])]);
}

/** Pairwise contrasts (pairwiseContrasts): the factor as one trial-level moderator, refitted with each level as reference. */
export const pairwiseMethod = (adjust = 'holm') => m(`Pairwise contrasts from the multilevel meta-regression (REML), CR2 SE, Satterthwaite df${adjust === 'holm' ? '; Holm-adjusted p' : ''}`,
  `The factor is the one moderator of the multilevel model (outcomes in trials, REML), refitted with each level as the reference, so each pair's difference has its CR2 cluster-robust CI on Satterthwaite df${adjust === 'holm' ? '; p values adjusted over the pairs by Holm’s step-down method' : ''}.`, ['reml', 'cr2', ...(adjust === 'holm' ? ['holm'] : [])]);

/** A meta-regression (metaRegression, numberRegression): REML, CR2 by trial; its omnibus F as HTZ, a slope's t on Satterthwaite df. */
export function regressionMethod({ multi = false, used = null, asked = null, permutations = null, slope = false, modelF = false } = {}) {
  const t = htzTest({ used, asked });
  const line = join(`${multi ? 'Multivariable' : 'Multilevel'} meta-regression (REML), outcomes in trials`, slope ? 'slope with CR2 SE, Satterthwaite df' : t.line,
    modelF ? 'model-based F also shown' : '', permutations ? `permutation test of the model-based F, ${permutations} permutations` : '');
  return m(line, [`${cap(line)}.`, t.detail, slope ? 'R² is the share of the between-trial variance (summed variance components) the moderator explains.' : '',
    permutations ? `The permutation p is (1 + draws with F at or above the observed) / (1 + ${permutations}), the moderator's values permuted between trials.` : ''].filter(Boolean).join(' '),
  ['reml', 'multilevel', 'cr2', 'htz', ...(permutations ? ['permutation'] : [])]);
}

/** The multilevel Egger tests (slopeTest on an SE): the effect regressed on its SE, outcomes in trials, CR2 by trial. */
export const eggerMethod = (on = 'sqrt_vi') => m(`Multilevel Egger-type regression on ${on === 'sei_mod' ? 'the SE without the effect-size term, √(2(1 − r)/n)' : 'the SE, √vi'} (REML), CR2 SE by trial`,
  'The effect is regressed on its standard error in the multilevel model (outcomes in trials, REML); the slope is tested with the CR2 cluster-robust SE on Satterthwaite df. Assessed from 10 trials.', ['egger', 'eggerml', 'cr2']);

export const looMethod = () => m('Leave one trial out: the primary model refitted without each trial; influence by Cook’s distance (> 4/k) and studentized residuals (Bonferroni)',
  'Each trial is left out in turn and the multilevel model (REML, CR2 by trial) refitted; a trial is influential when its Cook’s distance exceeds 4 / trials and outlying when the Bonferroni p of its studentized residual is below 0.05 (metafor cooks.distance, rstudent with cluster = trial).', ['influence', 'cr2']);
export const cumulativeMethod = () => m('Cumulative meta-analysis by publication year: the primary model refitted as each trial is added',
  'Trials are added in order of publication year (ties by name) and the multilevel model (REML, CR2 by trial) refitted at each step, from the first step with the plan’s minimum of trials.', ['cumulative', 'cr2']);

export const respondersMethod = () => m('Random-effects logistic model (binomial–normal GLMM, logit, ML), a random effect per sham arm',
  'Each sham arm\u2019s responders as binomial counts with a normal random intercept on the logit (rma.glmm, measure PLO; glmer with 7-point adaptive Gauss–Hermite quadrature, maximum likelihood); the pooled proportion, its 95% CI and prediction interval are back-transformed.', ['glmm']);
export const ratioMethod = () => m('Joint multilevel model of sham and active SMCR in the same trials (REML), CR2 by trial; ratio with Fieller 95% CI',
  'Sham and active SMCR are fitted in one model (~ 0 + type, outcomes in trials, REML); the ratio of the two pooled means has a Fieller interval on the smaller CR2 df, and active minus sham its CR2 CI.', ['reml', 'cr2', 'fieller']);
export const bootstrapMethod = (n = null) => m(`Trial bootstrap of the joint model${n ? `, ${n} resamples` : ''}; percentile 95% CI`,
  'Trials are resampled with replacement and the joint sham–active model refitted on each resample; the interval is the 2.5th and 97.5th percentiles of the ratios.', ['bootstrap']);

// ---- the change family's rows (lib/change-tables.mjs, lib/result-rows.mjs) ------------------------------------------------------------
const codeOf = r => str(r?.synthesis ?? r?.analysis ?? r?.code);
const statOf = (r, k) => r?.[k] ?? r?.stats?.[k] ?? null;
const textOf = (r, k) => r?.[k] ?? r?.texts?.[k] ?? r?.labels?.[k] ?? '';
const isTest = r => r?.kind === 'test' || /^test of subgroup/i.test(str(r?.term));

/**
 * The method of a row of the change syntheses (a table row of synthesisTable or a result row of a run), by the engine function its code
 * names (the codes classifyChange reads), told apart by what the row holds. `plan` is the change plan (its contrasts, resampling).
 */
export function changeRowMethod(r, plan = null) {
  const c = codeOf(r);
  // the effects table's figures (lib/change-tables.mjs effectSection): a leave-one-out forest, a funnel, a bubble plot of a moderator
  if (c === 'LOO') return looMethod();
  if (c === 'FUNNEL') return m('Funnel plot of each outcome against its SE around the primary pool; multilevel Egger-type tests (CR2 SE by trial)', `${poolMethod().detail} ${eggerMethod().detail}`, ['reml', 'cr2', 'egger', 'eggerml']);
  if (/^MR-/.test(c) && !/^MR-(MULTI|COEF|CONTRAST)$/.test(c)) return regressionMethod({ slope: true });
  if (/-TRIAL$/.test(c)) return m(`Per-trial composite of each trial\u2019s outcomes (ρ = ${plan?.trialComposite?.rho ?? 0.5}); pooled by the ${poolMethod().line.replace(/^M/, 'm')}`, '', ['reml', 'cr2']);
  if (/^EGGER/.test(c)) return eggerMethod(/without the effect-size|sqrt\(2|EGGER1/.test(`${c} ${textOf(r, 'title')}`) && c !== 'EGGER2' ? 'sei_mod' : 'sqrt_vi');
  if (/^RESP/.test(c)) return respondersMethod();
  if (c === 'RATIO') return ratioMethod();
  if (c === 'BOOT') return bootstrapMethod(statOf(r, 'draws') || (plan?.resampling?.bootstrap?.chunks || []).reduce((a, b) => a + b, 0) || null);
  if (c === 'AGG') return aggregatedMethod(plan?.assumedR ?? 0.5);
  if (c === 'TRL-SMD') return m('Meta-regression on one effect per trial (REML), Knapp–Hartung', 'One aggregated effect per trial (ρ = 0.5) for both the between-arm SMD and the sham SMCR; the SMD regressed on the sham SMCR by a random-effects meta-regression (REML) with the Knapp–Hartung t test.', ['reml', 'kh']);
  if (c === 'TRL-FAIL') return m('Logistic regression of a failed primary endpoint on the trial’s sham SMCR (Wald test)', 'One aggregated sham SMCR per trial; logistic regression by maximum likelihood, odds ratio per 1 SMCR with a Wald CI and p.');
  if (c === 'SAE-ITEM') return m('Descriptive: each sham arm\u2019s serious adverse events and participants, the data of the Poisson–normal pool');
  if (/^SAE/.test(c)) return m('Poisson–normal GLMM (log link), events per participant, a random effect per sham arm', 'Serious adverse events of each sham arm as Poisson counts with the arm’s participants as exposure and a normal random effect on the log rate (rma.glmm, measure IRLN); the rate is back-transformed.', ['glmm']);
  if (c === 'PCT') return m('Descriptive: median and interquartile range of the trials’ percent improvement (R type 7 quantiles)');
  if (c === 'GRADE') return m('GRADE certainty by the protocol’s rule', 'Certainty rated by the review protocol’s rule for each GRADE domain (risk of bias, inconsistency, imprecision, indirectness, small-study effects), from the primary model’s numbers.', ['grade']);
  if (c === 'TRIAL') return m(`Per-trial composite: unweighted mean of a trial’s outcomes, variance with ρ = ${plan?.trialComposite?.rho ?? 0.5} (for display)`);
  if (c === 'PLAN') return m('Worked planning example: sample size from the pooled sham change, checked by simulation');
  if (c === 'STANDING') return m('Descriptive: each trial’s standing in the primary analysis');
  if (c === 'MDD-POOL') return m('Minimum detectable SMCR: (t₀.₉₇₅ + t₀.₈) × CR2 SE on its Satterthwaite df (two-sided 5%, 80% power)', '', ['cr2']);
  if (c === 'MDD-TRIALS') return m('Trials needed for 80% power: the contrast’s CR2 SE scaled by √(trials now / trials needed)', '', ['cr2']);
  if (statOf(r, 'mdd') != null && !/^MDD/.test(c)) return changeRowMethod({ synthesis: 'MDD-POOL' });
  if (/^MR/.test(c)) {
    const coef = /^MR-(COEF|CONTRAST)$/.test(c) || r?.kind === 'coefficient' || r?.kind === 'contrast';
    if (coef) return m('Coefficient of the multilevel meta-regression (REML), outcomes in trials; CR2 SE, Satterthwaite df',
      'A coefficient (or a level against the reference) of the multilevel meta-regression (outcomes in trials, REML), with its CR2 cluster-robust CI and t test on Satterthwaite df.', ['reml', 'multilevel', 'cr2']);
    const q = /CR2 test on (\d+) of (\d+)/.exec(str(r?.note));
    const perms = statOf(r, 'p_p') != null || textOf(r, 'p_perm') ? statOf(r, 'permutations') : null;
    return regressionMethod({ multi: c === 'MR-MULTI', used: q ? Number(q[1]) : null, asked: q ? Number(q[2]) : null, modelF: statOf(r, 'f_m') != null || !!textOf(r, 'f_model'), permutations: perms });
  }
  if (r?.kind === 'contrast' || /^PAIR/.test(c)) {
    const def = (plan?.contrasts || []).find(d => d.code === c);
    return pairwiseMethod(def?.adjust ?? (statOf(r, 'p_adj') != null ? 'holm' : 'none'));
  }
  if (/^(SG-|G:)/.test(c) && isTest(r)) {
    const q = /(\d+) of (\d+) constraints/.exec(str(r?.note));
    const t = htzTest({ used: q ? Number(q[1]) : null, asked: q ? Number(q[2]) : null });
    const kh = statOf(r, 'f_kh') != null;
    return m(join('Test of subgroup differences: multilevel meta-regression (REML) with the factor at trial level', t.line, kh ? 'with Q-between and its Knapp–Hartung F on one effect per trial' : ''),
      [t.detail, kh ? 'Beside it, Q-between (REML, z) and its Knapp–Hartung F from a random-effects meta-regression on one aggregated effect per trial (ρ = 0.5).' : ''].filter(Boolean).join(' '), ['reml', 'cr2', 'htz', ...(kh ? ['kh'] : [])]);
  }
  // every other row is a pool of the primary model (P, S…, E…, R…, SI:, SG- levels, G:, ACT, SMD, RW, BENCH, SMCR, SMCR-class)
  return poolMethod({ structure: c === 'SMCR-class' && !r?.structure ? 'class' : (r?.structure ?? textOf(r, 'structure')), note: r?.note ?? '', est: statOf(r, 'estimate') ?? undefined });
}

/** The distinct method lines of a set of change rows, in their order: what a table that mixes analyses prints in its notes. */
export function changeRowsMethods(rows, plan = null, { max = 6 } = {}) {
  const seen = new Map();
  for (const r of rows || []) { const x = changeRowMethod(r, plan); if (!seen.has(x.line)) seen.set(x.line, x); if (seen.size > max) break; }
  return [...seen.values()];
}

// ---- printing ------------------------------------------------------------------------------------------------------------------------
export const methodText = x => (x?.line ? `Method: ${x.line}.` : '');
export const methodTitle = x => (x ? [x.detail, ...(x.refs || []).map(k => METHOD_REFS[k]).filter(Boolean)].join('\n') : '');
/** A quiet line under a result: the line, its detail and references on hover. */
export const methodHtml = (x, cls = 'meta') => (x?.line ? `<p class="${cls} method-line" data-method title="${esc(methodTitle(x))}">${esc(methodText(x))}</p>` : '');

// ---- Explore (lib/change-explore.mjs): an answer's method, by its kind --------------------------------------------------------------
/**
 * The method of an Explore answer: `a` is explore() or exploreKind()'s answer, read for what it computed (its pool's structure, its test
 * kind, whether levels and pairs were compared). Pairs have their own line (pairwiseMethod), under their list or matrix.
 */
export function exploreMethod(a = {}) {
  const resp = a.set === 'responders';
  if (a.kind === 'loo') return looMethod();
  if (a.kind === 'cumulative') return cumulativeMethod();
  if (a.kind === 'egger') return m(`${eggerMethod('sei_mod').line}; and on √vi`, eggerMethod().detail, eggerMethod().refs);
  if (a.kind === 'sets') return m(`Each set pooled by the ${poolMethod(a.sets?.find(x => x.kind !== 'responders')?.a?.pool || {}).line.replace(/^M/, 'm')}${a.sets?.some(x => x.kind === 'responders') ? '; responders by binomial–normal GLMM (logit)' : ''}; sets not tested against each other`,
    'The same narrowing asked of each set of rows; the sets share trials, so they are read side by side.', ['reml', 'cr2', 'glmm']);
  if (resp) return m(`${respondersMethod().line}${a.levels?.length ? '; each level pooled, levels not compared' : ''}`, respondersMethod().detail, ['glmm']);
  if (a.kind === 'number') return regressionMethod({ slope: true });
  return subgroupMethod(a.pool, a.test, { holmLevels: (a.levels || []).length > 1 });
}
/** The median split under a numeric question: each half pooled by the primary model, compared by the HTZ F of the two levels. */
export const medianSplitMethod = a => subgroupMethod(a.pool, a.test, { holmLevels: (a.levels || []).length > 1 });

/** The post hoc gap answers (lib/change-gaps.mjs), each slide's line: `perms` the permutations the answer's rows report, if any. */
export function gapMethod(show, { perms = null } = {}) {
  if (show === 'moderators') return regressionMethod({ modelF: true, permutations: perms });
  if (show === 'sensitivity') return m('Primary model without outlying or influential trials; PET, PEESE, trim-and-fill and a selection model; responders by binomial–normal GLMM',
    `${looMethod().detail} Small-study methods each with the SE with and without the effect-size term.`, ['influence', 'egger', 'eggerml', 'cr2', 'glmm']);
  if (show === 'sham-active') return m('One aggregated effect per trial for each arm (ρ = 0.5); correlation, meta-regression of active on sham, and Oldham’s slope',
    'Each trial’s sham and active SMCR aggregated over its outcomes with both arms (compound symmetry, ρ = 0.5), then compared across trials.', ['reml']);
  if (show === 'certainty') return changeRowMethod({ synthesis: 'GRADE' });
  if (show === 'power' || show === 'power-forest') return m('Detectable contrast: (t₀.₉₇₅ + t₀.₈) × CR2 SE on its Satterthwaite df (two-sided 5%, 80% power)', '', ['cr2']);
  return null;
}
/** A slide's show of an Explore answer (views/presentation-explore.mjs EXPLORE_SHOWS). */
export function showMethod(show, a = {}) {
  if (show === 'loo') return looMethod();
  if (show === 'cumulative' || show === 'cumulative-forest') return cumulativeMethod();
  if (show === 'pairs' || show === 'matrix') return pairwiseMethod();
  return exploreMethod(a);
}
