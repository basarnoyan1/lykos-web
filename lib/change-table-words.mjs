// The words of the change syntheses' `effects` source (work queue row 75): lib/change-tables.mjs effectFactsOf builds the rows in the worker
// (lib/change-worker.mjs) with a descriptor wherever a row is worded, and this module prints them on the page's thread, so a wording edit here
// keeps every kept fit (it is outside the fit's code hash, app/fit-code.mjs). The printed rows are what figures, queries and a run's effects
// hash select on, so each is the same text, with its keys in the same order, as before the split. Pure.
import { effectFactsOf, synthesisFactsOf, f2 } from './change-tables.mjs';
import { lib_dates$plural as plural } from "../boot.mjs";

const POOL = { subtotal: 'Subtotal', overall: 'Overall', pooled: 'Pooled', all: 'All trials' };
const POOL_K = { subtotal: 'Subtotal', overall: 'Overall', rate: 'Pooled rate' };

/** A sensitivity set's { group, label }: "X trials only, rest" is under X's heading; any other under "All trials". */
export function sensName(title) {
  const t = String(title ?? ''), m = /^([^,]+? trials only), (.+)$/.exec(t);
  return m ? { group: m[1], label: /^[a-z]\b/.test(m[2]) ? m[2] : m[2].charAt(0).toUpperCase() + m[2].slice(1) } : { group: 'All trials', label: t };
}

/** The text of one descriptor (see lib/change-tables.mjs); a value that is no descriptor is itself. */
export function wordOf(x) {
  if (!Array.isArray(x)) return x;
  const [kind, a, b, c] = x;
  switch (kind) {
    case 'pool': return `${POOL[a]} (${b} trials, ${c} outcomes)`;
    case 'poolK': return `${POOL_K[a]} (${b} trials)`;
    case 'pi': return 'Prediction interval';
    case 'all': return 'All trials';
    case 'trials': return 'Trials';
    case 'outcomes': return plural(a, 'outcome');
    case 'sens': return `${sensName(a).label} (${b}/${c})`;
    case 'sensGroup': return sensName(a).group;
    case 'without': return `Without ${a}`;
    case 'fitted': return 'Fitted';
    default: throw new Error(`change tables: no words for ${kind}`);
  }
}

const printed = new WeakMap();
/** The `effects` source printed from its facts: { columns, rows, members }, each row's keys in their order. Made once per facts object. */
export function effectWords(facts) {
  if (!facts?.rows) return facts;
  let got = printed.get(facts);
  if (!got) {
    const rows = facts.rows.map(r => { const o = {}; for (const k of Object.keys(r)) o[k] = wordOf(r[k]); return o; });
    printed.set(facts, (got = { ...facts, rows }));
  }
  return got;
}
/** The printed `effects` source of a model (lib/change-synthesis.mjs), as lib/change-records.mjs and lib/analysis-run.mjs read it. */
export const effectRowsOf = m => effectWords(effectFactsOf(m));

// ---- the syntheses source (lib/change-tables.mjs synthesisFactsOf) ------------------------------------------------------------------
export const f1 = x => (x == null || !Number.isFinite(x) ? 'NA' : x.toFixed(1));
const cap1 = t => String(t).charAt(0).toUpperCase() + String(t).slice(1);
export const pText = p => (p == null || !Number.isFinite(p) ? 'NA' : p < 0.001 ? '<0.001' : p.toFixed(3));
const ciWords = (est, lo, hi, note) => (est == null ? (note?.startsWith('fewer') ? 'Not pooled (<3 trials)' : cap1(note || 'not pooled')) : `${f2(est)} (${f2(lo)} to ${f2(hi)})`);
/** A pool's estimate and CI as printed, or why it is not pooled; its prediction interval. */
export const ciText = p => ciWords(p?.est, p?.ci_lo, p?.ci_hi, p?.note);
export const piText = p => (p?.pi_lo == null ? '' : `${f2(p.pi_lo)} to ${f2(p.pi_hi)}`);
const pctOf = x => (x == null ? '' : x > 0.999 ? 'More than 99.9%' : x < 0.001 ? 'Less than 0.1%' : `${(100 * x).toFixed(1)}%`);
// a moderator's slope to 2 decimals, or 4 when every limit is under 0.1
const g4 = (x, d) => (x == null || !Number.isFinite(x) ? 'NA' : x.toFixed(d));
const slope = (e, a, b) => { const d = Math.max(...[e, a, b].map(v => Math.abs(v ?? 0))) >= 0.1 ? 2 : 4; return `${g4(e, d)} (${g4(a, d)} to ${g4(b, d)})`; };
const ci2 = (e, a, b) => `${f2(e)} (${f2(a)} to ${f2(b)})`, ci1 = (e, a, b) => `${f1(e)} (${f1(a)} to ${f1(b)})`;
const unitsOf = u => u || 'units of exposure';
const NE = 'Not estimable', LOW_DF = 'CR2 df below 4: unreliable';
const TITLES = { primary: 'Sham SMCR', active: 'Active-arm SMCR', smd: 'Between-arm SMD', withdrawal: 'Randomized-withdrawal sham phases', responders: 'Sham responders' };
const GRADE_TERM = { risk_of_bias: 'Risk of bias', inconsistency: 'Inconsistency', imprecision: 'Imprecision', small_study: 'Small-study effects', indirectness: 'Indirectness' };

/** The words of each kind of descriptor; the arguments are printed first (a descriptor in a descriptor). */
const TABLE = {
  T: k => TITLES[k],
  ci: ciWords,
  ci2, ci1, slope, f2, f1, p: pText, pct: pctOf,
  to2: (a, b) => `${f2(a)} to ${f2(b)}`, to1: (a, b) => `${f1(a)} to ${f1(b)}`,
  k2: (a, b) => `${a}/${b}`, k3: (a, b, c) => `${a}/${b}/${c}`,
  F: (F, a, b) => (F == null ? 'NA' : `${f2(F)} (${a}, ${Number.isInteger(b) ? b : f1(b)})`),
  colon: (a, b) => `${a}: ${b}`, comma2: (a, b) => `${a}, ${b}`, minus: (a, b) => `${a} − ${b}`,
  comma: list => list.join(', '), semi: list => list.map(tableWordOf).join('; '),
  vs: (a, ka, b, kb) => `${a} (${ka}) vs ${b} (${kb})`, against: (a, b) => `${a} against ${b}`, of: (a, b) => `${a} of ${b}`,
  named: list => list.map(([level, k]) => `${level} (${k})`).join('; '),
  notEstimable: () => NE, notEstimableLc: () => 'not estimable', notEstimableOne: () => 'Not estimable (one trial alone identifies it)',
  notEstimated: () => 'Not estimated', notEstimatedK: k => `Not estimated (${k ?? 'too few'} trials)`, notPooled: () => 'Not pooled',
  notPooledOf: (e, n) => `Not pooled; ${e} of ${n}`, none: () => 'None', noneLc: () => 'none', lowDf: () => LOW_DF,
  notRunCurrent: () => 'not run on the current data', notRunLc: () => 'not run', notRunBecause: why => `Not run: ${why}`,
  cr2On: (used, all) => `CR2 test on ${used} of ${all} coefficients (a level with one trial has no CR2 variance)`,
  oneLevelRows: () => 'One level only in the rows: no contrast to test', oneLevelIn: k => `One level only in ${k} trials: no contrast to test`,
  measureNote: (note, unit, changed, left) => [note, unit ? `Unit: ${unit}` : '', changed != null ? `${changed} outcomes from the pre-randomization baseline` : '',
    Object.keys(left || {}).length ? `Left out: ${Object.entries(left).map(([k, v]) => `${v} ${k}`).join('; ')}` : ''].filter(Boolean).join('. '),
  converted: (title, to, from, how) => `${title}, ${to} with ${from} converted (${how})`,
  convNote: (n, from, own, to, out) => `${plural(n, 'arm')} converted from ${from}, ${own} on ${to}${Object.keys(out || {}).length ? `; not converted: ${Object.entries(out).map(([k, v]) => `${k} ${v}`).join(', ')}` : ''}`,
  inClasses: t => `${t}, outcomes in trials in classes`, aggregated: t => `${t}, one aggregated effect per trial (rho 0.5), Knapp-Hartung`,
  twoLevel: () => 'trial (two-level)', i2: x => `I2 = ${f1(x)}%`, classNotFitted: () => 'class level not fitted',
  oneInstrument: (t, x) => `${t}, one instrument: ${x}`,
  ratioTitle: () => 'Sham/active ratio (joint model)',
  ratio: (r, lo, hi) => (r == null ? 'Not estimated (<3 trials)' : lo == null || hi == null ? `${f2(r)} (CI unbounded)` : ci2(r, lo, hi)),
  ratioLo: (r, lo, hi) => (r == null ? 'Not estimated (<3 trials)' : lo == null ? `${f2(r)} (CI unbounded)` : ci2(r, lo, hi)),
  ratioNote: (s, a, d, lo, hi) => `pooled sham ${f2(s)}, pooled active ${f2(a)}; active minus sham ${f2(d)} (${f2(lo)} to ${f2(hi)})`,
  pModelNote: p => `model-based p ${p < 0.001 ? '< 0.001' : `= ${p.toFixed(3)}`}`,
  bootTitle: () => 'Sham/active ratio, trial bootstrap (percentile 95% CI)', bootNote: (n, share) => `${n} resamples; active SMCR at or below 0 in ${f1(100 * share)}%`,
  trialsFailed: (scale, n) => `${scale}; ${n} trials failed`,
  saeTitle: () => 'Serious adverse events per sham-arm participant (Poisson-normal GLMM)',
  saeNote: (events, zero, crude, unusable, changed, missing) => `${events} events; ${zero} arms with none; crude ${f2(crude)}; ${unusable} trials not usable${changed ? `; ${changed} coded cells changed since coding` : ''}${missing ? `; ${missing} coded arms no longer in the record` : ''}`,
  pctTitle: () => 'Sham-arm percent improvement (median, IQR)', range: (a, b) => `range ${f1(a)} to ${f1(b)}`,
  benchTitle: () => 'Benchmark by indication class',
  gradeTitle: () => 'Certainty of the evidence (the protocol’s rule)', gradeTerm: k => GRADE_TERM[k], judgedOn: (basis, now) => `Judged on ${basis}; the pool is now ${now}`,
  per: n => `per ${n}`, pairwiseBy: by => `Pairwise differences by ${by}`, subgroupsBy: by => `Subgroups by ${by}`, subgroupsByLc: by => `subgroups by ${by}`,
  sgTest: () => 'Test of subgroup differences',
  sgNote: (compared, left, minTrials, tested, used, all, df2) => [`Compared: ${compared || 'none'}`, left ? `fewer than ${minTrials} trials, left out: ${left}` : '', tested ? '' : 'no comparison',
    tested && used < all ? `CR2 test on ${used} of ${all} coefficients` : '', tested && df2 < 4 ? LOW_DF : ''].filter(Boolean).join('; '),
  compositeTitle: () => 'Per-trial unweighted composite of the outcome SMCRs', flagged: (n, k, where) => `${n} of ${k} outcomes outside ${where}`,
  saeItemTitle: () => 'Serious adverse events in sham groups: what the pool rests on',
  meanRate: () => 'Mean of the fitted distribution of trial rates', meanRateNote: () => 'exp(mean log rate + variance / 2), events per participant',
  halfGroups: () => 'Groups that hold half of the events', halfOf: (g, e, all) => `${g} (${e} of ${all} events)`,
  largestGroup: () => 'Largest number of events in one sham group', inParticipants: (e, n) => `${e} in ${n} participants`,
  countingParticipants: () => 'Groups counting participants with an event, not events', lowerBound: () => 'a lower bound of the events',
  overN: () => 'Groups with more events than participants', overNNote: list => list.map(([t, e, n]) => `${t} ${e} events in ${n} participants`).join('; '),
  exposureField: f => `Exposure field ${f}: median (range)`,
  groupsHave: (g, all, without, ev) => `${g} of ${all} groups have a value${without.length ? `; not ${without.join(', ')} (${ev} events)` : ''}`,
  eventsPer: (per, unit, how) => `Events per ${per} ${unitsOf(unit)}, ${how}`, ratePer: (per, unit) => `rate per ${per} ${unitsOf(unit)}`,
  exposureModelNote: (e, time, unit, tau2) => `${e} events, ${Math.round(time)} ${unit || 'units'}; variance of the log rate ${f2(tau2)}`,
  eventsOver: (e, time, unit) => `${e} events over ${Math.round(time)} ${unit || 'units'}`,
  perParticipantModel: () => 'Events per participant in the same groups, model',
  tau2Rate: () => 'Variance of the log rate between trials', logScale: () => 'on the log scale', crudeRatio: () => 'Crude ratio of events to participants',
  eventsOverP: (e, n) => `${e} events over ${n} participants`, noEvent: () => 'Groups without an event',
  halfGroupsWith: () => 'Groups that hold half of the events, with their events and participants', eventsIn: (t, e, n) => `${t} ${e} events in ${n} participants`,
  eventsPerPI: (per, unit) => `Events per ${per} ${unitsOf(unit)}, 95% prediction interval`,
  exposureFieldLeft: f => `Exposure field ${f}: median and range, with the groups left out`,
  whole: (a, b, c) => { const w = v => (v == null ? '' : Number.isInteger(v) ? String(v) : f1(v)); return `${w(a)} (${w(b)} to ${w(c)})`; },
  planTitle: u => `Planning example on ${u}`,
  sdAtR: r => `SD of the change at a correlation of ${r}`, sdAtRNote: r => `${r === 0.5 ? 'With a correlation of 0.5 the SD of the change equals the baseline SD; ' : ''}given for comparison`,
  refSD: () => 'Reference baseline SD', noRefSD: u => `Not computed: no sham or active group on ${u} prints a baseline SD`, groups: n => `${n} groups`,
  sdChange: () => 'SD of the change', sdNotUsed: () => 'Not used: fewer than three trials print it', sdUsed: () => 'SD of the change used', shamChange: () => 'Sham change',
  differenceOf: l => `Difference: ${l}`, perGroupOf: l => `Participants per group: ${l}`,
  activeCounts: () => 'Improvement in the active group the design counts on', dLo: () => 'True difference at the lower end of the prediction interval',
  powerLo: () => 'Power at the lower end', dHi: () => 'True difference at the upper end of the prediction interval', powerHi: () => 'Power at the upper end',
  powerDesign: () => 'Power of the design', powerDesignNote: () => 'Also the power when the sham change cancels in the comparison',
  predictive: () => 'Predictive distribution of the sham change', predictiveText: (mean, scale, df) => `${f2(mean)} (scale ${f2(scale)}, t on ${f1(df)} df)`,
  expectedPower: () => 'Expected power of the design', pHalf: () => 'Probability that the power is below 50%', belowPoints: d => `True difference below ${f2(d)} points`,
  pNeg: () => 'Probability that the true difference is zero or negative', ceiling: () => 'Ceiling of the expected power',
  power2n: () => 'Expected power with twice the participants', power4n: () => 'Expected power with four times the participants',
  n80: () => 'Participants per group for an expected power of 80%', noSampleSize: () => 'None: no sample size gives it',
  shamChangePI: () => 'Sham change, 95% prediction interval', predictiveDf: () => 'Degrees of freedom of the predictive distribution',
  predictiveDfNote: () => 'CR2 Satterthwaite df of the pool; a t distribution', simCheck: () => 'Check by simulation',
  simText: (e, half, neg) => `Expected power ${pctOf(e)}; power below 50% in ${pctOf(half)}; difference zero or negative in ${pctOf(neg)}`,
  simMethod: seed => `generator mulberry32, seed ${seed}`,
  simNote: (draws, seed, agrees, tol) => `${draws.toLocaleString('en-US')} draws of the t variate (a standard normal over the root of a gamma variate), generator mulberry32, seed ${seed}; ${agrees ? `agreement with the integration required within ${f1(100 * tol)} percentage points` : `disagrees with the integration by more than ${f1(100 * tol)} percentage points`}`,
  part: (name, c) => `${name}: ${c == null ? 'not estimable' : `${f2(c[0])} (CR2 ${f2(c[1])} to ${f2(c[2])})`}`,
  // the factor named without its qualifier in brackets ("Modality (levels with 3 or more trials)" is Modality)
  refIs: (title, level) => `${String(title).replace(/ \([^)]*\)$/, '')} = ${level}`,
  contrastsTerm: () => 'Contrasts against the reference', noCoefficient: () => 'Not estimable (no coefficient)', reference: list => `reference: ${list.map(tableWordOf).join('; ')}`,
  budget: (k, trials, per10) => `${plural(k, 'coefficient')} for ${trials} trials${k > per10 ? ': above one per 10 trials' : ''}`,
  standingTitle: () => 'Standing of each trial in the primary sham SMCR analysis',
  mddText: (mdd, se, df) => `MDD ${f2(mdd)} (SE ${f2(se)}, df ${f1(df)})`, mddByClass: () => 'Minimum detectable SMCR against 0, by indication class',
  mddOf: t => `Minimum detectable SMCR against 0: ${t}`, trialsNeededTitle: power => `Trials needed to detect a class difference (${Math.round(power * 100)}% power)`,
  detectableNow: k => `Detectable now with ${k} trials`, trialsNow: (n, k) => `${n} trials (now ${k})`, seScaled: code => `${code}: SE scaled by √(k now / k needed)`,
  bayesTitle: t => `${t}, Bayesian partial pooling`, crI: (e, a, b) => `${f2(e)} (CrI ${f2(a)} to ${f2(b)})`,
  bayesNote: (p, tau, note) => `P(> 0) = ${f2(p)}; ${tau.map(([k, med, lo, hi]) => `τ ${k} ${f2(med)} (${f2(lo)} to ${f2(hi)})`).join(', ')}; ${note}`,
  partialNote: p => `Partially pooled toward the mean; P(> 0) = ${f2(p)}`,
};
TABLE.semiWords = TABLE.semi;

/** Whether `x` is a syntheses descriptor: an array whose first element is "@" and a kind. */
const isTableWord = x => Array.isArray(x) && typeof x[0] === 'string' && x[0].charCodeAt(0) === 64;
/** The text of one syntheses descriptor; any other value is itself. */
export function tableWordOf(x) {
  if (!isTableWord(x)) return x;
  const say = TABLE[x[0].slice(1)];
  if (!say) throw new Error(`change tables: no words for ${x[0]}`);
  return say(...x.slice(1).map(tableWordOf));
}
/** The kinds of descriptor the syntheses source has words for (a test names each kind the facts use). */
export const TABLE_WORD_KINDS = Object.freeze(Object.keys(TABLE));

export const SYNTHESIS_COLUMNS = [['synthesis', 'Synthesis', 'text'], ['title', 'Analysis', 'text'], ['level', 'Level', 'text'], ['term', 'Term', 'text'], ['structure', 'Structure', 'text'], ['order', 'Order', 'number'],
  ['trials', 'Trials', 'number'], ['outcomes', 'Outcomes', 'number'], ['participants', 'Participants', 'number'], ['counts', 'Trials/outcomes/participants', 'text'],
  ['estimate', 'Estimate', 'number'], ['lo', 'Lower 95% CI', 'number'], ['hi', 'Upper 95% CI', 'number'], ['pi_lo', 'Lower PI', 'number'], ['pi_hi', 'Upper PI', 'number'],
  ['df', 'df', 'number'], ['p', 'p', 'number'], ['ci_text', 'Estimate (95% CI)', 'text'], ['pi_text', 'PI', 'text'], ['class_text', 'Protocol structure (class level)', 'text'],
  ['note', 'Note', 'text'], ['trials_extracted', 'Trials extracted', 'number'], ['smcr_counts', 'SMCR trials/participants', 'text'], ['resp_counts', 'Responder trials/participants', 'text'],
  ['resp_text', 'Responders % (95% CI)', 'text'], ['ratio_trials', 'Ratio trials', 'number'], ['ratio_text', 'Sham/active ratio (Fieller 95% CI)', 'text'],
  ['resp_trials', 'Responder trials', 'number'], ['resp_participants', 'Responder participants', 'number'], ['resp', 'Responders', 'number'], ['resp_lo', 'Responders lower 95% CI', 'number'],
  ['resp_hi', 'Responders upper 95% CI', 'number'], ['ratio', 'Sham/active ratio', 'number'], ['ratio_lo', 'Ratio lower 95% CI (Fieller)', 'number'], ['ratio_hi', 'Ratio upper 95% CI (Fieller)', 'number'],
  ['f_model', 'F (df), model-based', 'text'], ['p_model', 'p, model-based', 'text'], ['f_cr2', 'F (df), CR2', 'text'], ['p_cr2', 'p, CR2', 'text'], ['p_perm', 'p, permutation', 'text'],
  ['permutations', 'Permutations', 'number']];

// a row's labels are printed one by one; its reads (lib/run-reads.mjs) and untraced keys are data, kept as they are
const KEEP = new Set(['reads', 'untraced']);
const printedTables = new WeakMap();
/** The `syntheses` source printed from its facts (lib/change-tables.mjs synthesisFactsOf): { columns, rows, members }, each row's keys in their
 * order, a note starting with a capital letter (2 Nov 2026). Made once per facts object. */
export function tableWords(facts) {
  if (!facts?.rows) return facts;
  let got = printedTables.get(facts);
  if (!got) {
    const rows = facts.rows.map(r => {
      const o = {};
      for (const k of Object.keys(r)) {
        const v = r[k];
        o[k] = KEEP.has(k) ? v : k === 'labels' && v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).map(([a, b]) => [a, tableWordOf(b)])) : tableWordOf(v);
      }
      if (typeof o.note === 'string' && /^[a-z]/.test(o.note)) o.note = o.note.charAt(0).toUpperCase() + o.note.slice(1);
      return o;
    });
    printedTables.set(facts, (got = { columns: SYNTHESIS_COLUMNS, ...facts, rows }));
  }
  return got;
}
/** The printed `syntheses` source of a model (lib/change-synthesis.mjs), as lib/change-records.mjs and lib/analysis-run.mjs read it; `reads`
 * as synthesisFactsOf's. */
export const synthesisRowsOf = (m, opts) => tableWords(synthesisFactsOf(m, opts));
