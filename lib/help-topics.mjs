// Help for the questions a meeting asks and a reviewer half remembers (docs/Explore_And_Help.md, "Help"; the owner, 28 Nov 2026: "increasing
// the power of analyses etc I cannot answer sometimes I dont remember the concepts etc and cannot find how to do it easily in the app").
// One table: the question, the concept in a few sentences, what the app can do about it and where that is done. Shown only when asked: the
// command palette's "How to" rows (lib/palette-named.mjs), and the Advisor's Questions (views/analysis-advisor.mjs), which adds the project's
// own numbers. The assistant's "where is" list (lib/assistant-help.mjs) and the glossary (lib/glossary.mjs) read the same table. Pure, no
// imports: the thresholds named in the sentences are the advisor's (lib/analysis-advisor.mjs), and a test holds the two together.
//
// A route is where a thing is done: { view } with, for Analysis, `select` (advisor | tools | pooled) and `tool` (a calculator), and for the
// Synthesis explorer `select: 'explore'`. `needs` names what the project must have for the route to exist (routesFor leaves the others out).

const ADVISOR = { view: 'analysis', select: 'advisor', needs: 'advisor', where: 'Analysis › Advisor' };
const POOLED = { view: 'analysis', select: 'pooled', needs: 'pooled', where: 'Analysis, the outcome\'s page' };
const EXPLORE = { view: 'syntheses', select: 'explore', needs: 'change', where: 'Synthesis explorer › Explore' };
const POWER_CALC = { view: 'analysis', select: 'tools', tool: 'power', needs: 'tools', where: 'Analysis › Calculators › Power' };
const EXTRACTION = { view: 'extraction', where: 'Extraction' };

export const HELP_TOPICS = Object.freeze([
  { id: 'power', question: 'How do I increase the power of an analysis?',
    words: 'power powered underpowered detect detectable significant significance nonsignificant precision precise narrow wide interval sample',
    concept: ['Power is the chance that an analysis detects a true effect of a given size.',
      'A meta-analysis gains power from more studies, more participants and less variation between studies, not from a different test.',
      'Power computed from the observed effect only restates the p value: report the smallest effect the analysis could detect.'],
    can: [{ label: 'See what would add the most', detail: 'Outcomes to extract, authors to ask and full texts to retrieve, ranked by what each adds.', route: ADVISOR },
      { label: 'See the difference each pool could detect', detail: 'For the whole analysis and for each group of a split.', route: EXPLORE },
      { label: 'Compute the power for an effect you name', detail: 'From the studies\' variances, for the pooled effect and the Q test.', route: POWER_CALC },
      { label: 'Extract the outcome from more studies', detail: 'A study with no value for the outcome adds nothing to its pool.', route: EXTRACTION }],
    term: ['statistical power', 'The chance that an analysis detects a true effect of a given size.'] },
  { id: 'heterogeneity', question: 'What do I do about high heterogeneity?',
    words: 'heterogeneity heterogeneous i2 tau tau2 inconsistent inconsistency variation differ different',
    concept: ['Heterogeneity is variation between the studies\' true effects, beyond chance.',
      'τ² is its size; I² is the share of the observed variation it accounts for.',
      'Allow for it with a random-effects model, describe it with a prediction interval, and look for its cause.',
      'Do not drop studies to shrink it.'],
    can: [{ label: 'Set the model and the prediction interval', detail: 'Model and Prediction interval, in the outcome\'s details.', route: POOLED },
      { label: 'Look for a characteristic that explains it', detail: 'Split by any field, with the test between the groups.', route: EXPLORE },
      { label: 'Find the studies that drive it', detail: 'Diagnostics and GOSH under the result; Leave one out in the outcome\'s details.', route: POOLED },
      { label: 'Read how each outcome\'s heterogeneity is handled', detail: 'The model, the interval and the reasons, per outcome.', route: ADVISOR }],
    term: ['heterogeneity', 'Variation between the studies\' true effects, beyond what chance explains.'] },
  { id: 'subgroups', question: 'How do I compare subgroups, and how many can I test?',
    words: 'subgroup subgroups split stratify stratified group groups multiplicity multiple comparisons holm bonferroni invasive only',
    concept: ['A subgroup analysis pools the studies of each level of a characteristic and tests whether the pools differ.',
      'Every extra test raises the chance of a false positive, so few registered subgroups are credible and the rest are post hoc.',
      'A level with fewer than four studies gives an unstable estimate, and one study gives none.'],
    can: [{ label: 'Split the analysis by any field', detail: 'Each group\'s pool, the test between them and Holm-adjusted differences.', route: EXPLORE },
      { label: 'Pool by a moderator', detail: 'Moderator, in the outcome\'s details: subgroups for groups, a regression for a number.', route: POOLED },
      { label: 'See which subgroups have enough studies', detail: 'Each registered or possible subgroup, with its studies per level.', route: ADVISOR }],
    term: ['subgroup analysis', 'Pooling the studies of each level of a characteristic and testing whether the pools differ.'] },
  { id: 'sensitivity', question: 'How do I check that a result is robust?',
    words: 'sensitivity robust robustness without excluding exclude leave one out outlier influential influence fragile fragility',
    concept: ['A sensitivity analysis repeats the pooling under another reasonable choice: without one study, without high risk of bias, with another model.',
      'A conclusion that holds across them is robust; one that changes is reported with the choice that changes it.'],
    can: [{ label: 'Leave trials out or keep only some', detail: 'Leave out and Keep only, answered on the page.', route: EXPLORE },
      { label: 'Run the sensitivity panels', detail: 'Sensitivity analyses, Missing outcome data and Fragility, under the result.', route: POOLED },
      { label: 'See the sensitivity sets the data call for', detail: 'Per outcome: imputed values, risk of bias, assumed correlations.', route: ADVISOR }],
    term: ['sensitivity analysis', 'Repeating an analysis under another reasonable choice to see whether the conclusion holds.'] },
  { id: 'small-study', question: 'How do I check for publication bias?',
    words: 'publication funnel egger asymmetry small study effects trim fill selection unpublished',
    concept: ['Small-study effects are smaller studies showing larger effects; publication bias is one cause, and a funnel plot shows it as asymmetry.',
      'A test of asymmetry needs about ten studies: with fewer it cannot tell asymmetry from chance.'],
    can: [{ label: 'Draw the funnel and run the tests', detail: 'Funnel plot and Small-study effects, under the result.', route: POOLED },
      { label: 'See which outcomes reach ten studies', detail: 'And how many more studies each of the others needs.', route: ADVISOR }],
    term: ['small-study effects', 'Smaller studies showing larger effects than larger ones; publication bias is one cause.'] },
  { id: 'model', question: 'Which model and effect measure should I use?',
    words: 'model measure random fixed common effect effects smd hedges mean difference odds ratio reml estimator knapp hartung',
    concept: ['The effect measure is the scale studies are compared on: a mean difference or SMD for measurements, a risk or odds ratio for events.',
      'A random-effects model assumes the true effects differ between studies and is the usual choice; a common-effect model assumes one true effect.',
      'The registered choice stands; another choice is a sensitivity analysis.'],
    can: [{ label: 'Read the measure and model the data support', detail: 'Per outcome, with the reasons and what is registered.', route: ADVISOR },
      { label: 'Change the measure or the model', detail: 'Effect measure, Model and Confidence interval, in the outcome\'s details.', route: POOLED }],
    term: null },
  { id: 'prediction-interval', question: 'What is a prediction interval?',
    words: 'prediction interval range new future study confidence',
    concept: ['The confidence interval describes the average effect across the studies.',
      'The prediction interval is the range in which the true effect of a new, similar study is expected to fall.',
      'With heterogeneity it is wider, and it can include no effect when the average is significant.'],
    can: [{ label: 'Add it to a pooled result', detail: 'Prediction interval, in the outcome\'s details.', route: POOLED }],
    term: ['prediction interval', 'The range in which the true effect of a new, similar study is expected to fall.'] },
  { id: 'meta-regression', question: 'When can I use meta-regression?',
    words: 'meta regression metaregression moderator covariate slope trend dose duration year continuous association',
    concept: ['Meta-regression relates the studies\' effects to a characteristic of the studies, such as dose, follow-up or year.',
      'It needs about ten studies per characteristic.',
      'It describes studies, not patients: a trend across trials need not hold within them.'],
    can: [{ label: 'Test the slope of a number', detail: 'Split by a number: its median split and its slope.', route: EXPLORE },
      { label: 'Regress on a moderator', detail: 'Moderator, in the outcome\'s details: a number is a regression.', route: POOLED },
      { label: 'See which moderators have enough studies', detail: 'Moderators worth a regression, and those worth extracting.', route: ADVISOR }],
    term: ['meta-regression', 'Relating the studies\' effects to a characteristic of the studies, such as dose or year.'] },
]);

export const helpTopic = id => HELP_TOPICS.find(t => t.id === id) || null;

/** What the project has, for routesFor: { advisor, tools, pooled, change } (views/analysis.mjs helpHas, views/syntheses.mjs hasChangePlan). Unknown reads as present. */
export const routesFor = (topic, has = {}) => topic.can.filter(c => !c.route.needs || has[c.route.needs] !== false);

// ---- finding a topic from what was typed -------------------------------------------------------------------------------------------------
// The palette's own match wants every typed word in a row's text, which a spoken question never satisfies ("increasing the power of
// analyses"). Here the words that carry no topic are dropped, the rest are stemmed, and a topic is found by the words it shares.
const STOP = new Set(('a an the of in on to for and or is are was be do does did can could should would will i we you my our it its this that these those how what when where which why who '
  + 'with about from by at as not no than then there more most much many less very get make use using need want run check see find show increase increasing increased raise improve '
  + 'analysis analyses analyze study studies trial trials result results data meta outcome outcomes paper review app lykos one test tests have has').split(' '));
const stem = w => w.replace(/(?:ies)$/, 'y').replace(/(?:ing|ed|es|s)$/, '');
const fold = t => String(t ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/²/g, '2').replace(/τ/g, 'tau');
const tokens = t => fold(t).match(/[a-z0-9]+/g) || [];
const INDEX = HELP_TOPICS.map(t => ({ topic: t, words: new Set(tokens(t.words).map(stem)) }));

/** The topics a typed question is about, best first (at most `limit`): by the topic words it shares; an id or the question's own text also finds it. */
export function findHelp(query, { limit = 3 } = {}) {
  const q = fold(query).trim(); if (q.length < 3) return [];
  const typed = tokens(q), words = typed.filter(w => !STOP.has(w)).map(stem).filter(w => w.length >= 2), last = stem(typed.at(-1) || '');
  return INDEX.map(({ topic, words: tw }) => {
    let score = words.filter(w => tw.has(w)).length * 2;
    // the word still being typed finds a topic by its start ("heterog")
    if (!score && last.length >= 4 && !STOP.has(typed.at(-1)) && [...tw].some(w => w.startsWith(last))) score = 1;
    if (fold(topic.question).includes(q)) score += 3;
    return { topic, score };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map(x => x.topic);
}

/** Rows for the assistant's "where is" list (lib/assistant-help.mjs WHERE): [phrase, view, where], one per place a topic's first route names. */
export const HELP_WHERE = Object.freeze(HELP_TOPICS.map(t => [t.words.split(' ').slice(0, 6).join(' '), t.can[0].route.view, `${t.can[0].route.where}: ${t.can[0].label.toLowerCase()}`]));

/** Terms for the glossary (lib/glossary.mjs): { term: one sentence }. */
export const HELP_TERMS = Object.freeze(Object.fromEntries(HELP_TOPICS.filter(t => t.term).map(t => t.term)));

/**
 * What of a project's advice belongs under a topic (views/analysis-advisor.mjs): an outcome's advice items by `area` (and, where one area
 * serves two topics, the start of the item's id), and the plan's opportunities by the start of their id.
 */
export const HELP_ADVICE = Object.freeze({
  power: { areas: ['power'], opps: ['extract:', 'pool:', 'contact:', 'retrieve:', 'check:'] },
  heterogeneity: { areas: ['heterogeneity'], opps: [] },
  subgroups: { areas: ['subgroups'], ids: 'subgroup:', opps: ['subgroup:'] },
  sensitivity: { areas: ['sensitivity'], opps: [] },
  'small-study': { areas: ['small-study'], opps: ['small-study:'] },
  model: { areas: ['measure', 'model'], opps: [] },
  'prediction-interval': { areas: ['heterogeneity'], opps: [] },
  'meta-regression': { areas: ['subgroups'], ids: 'metareg:', opps: ['metareg:', 'dose:'] },
});
/** The advice items and opportunities of a topic: `items` of one outcome's advice, `opportunities` of the plan (those not applicable left out). */
export function adviceFor(topicId, { items = [], opportunities = [] } = {}) {
  const a = HELP_ADVICE[topicId]; if (!a) return { items: [], opportunities: [] };
  return { items: items.filter(i => a.areas.includes(i.area) && (!a.ids || String(i.id).startsWith(a.ids))),
    opportunities: opportunities.filter(o => o.status !== 'not-applicable' && a.opps.some(p => String(o.id).startsWith(p))) };
}

/** Where things are, for "where do I find ...": a phrase, the view, and what is there. */
export const WHERE = [
  ['duplicate records', 'library', 'Library › Duplicates'], ['full text pdf', 'library', 'Library: attach or fetch a PDF'],
  ['search log', 'search', 'Search › Log'], ['labels', 'screening', 'Screening inspector › Labels'], ['assignments calibration', 'screening', 'Screening inspector › Assignments'],
  ['conflicts', 'screening', 'Screening › Conflicts'], ['stopping recall check', 'screening', 'Screening inspector › Stopping'],
  ['cell rules', 'extraction', 'Extraction › Rules'], ['codebook', 'extraction', 'Extraction › Export › Codebook'], ['double extraction', 'extraction', 'Extraction › More › Double extraction'],
  ['risk of bias', 'appraisal', 'Appraisal'], ['forest plot funnel', 'analysis', 'Analysis'], ['grade certainty', 'certainty', 'Certainty'],
  ['prisma flow checklist', 'reporting', 'Reporting'], ['ai use record', 'reporting', 'Reporting › AI use'], ['submission bundle', 'reporting', 'Reporting › Export bundle'],
  ['model usage cost', 'settings', 'Settings › Usage'], ['model profiles keys', 'settings', 'Settings › Models'], ['organise folder', 'files', 'Project folder › Organise'],
  ['workflows runs', 'workflows', 'Workflows'], ['tables figures outputs', 'outputs', 'Tables and figures'],
  ...HELP_WHERE,   // where the help topics' questions are answered (lib/help-topics.mjs)
];
export function whereIs(query) {
  const words = String(query || '').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [];
  return WHERE.map(([phrase, view, where]) => ({ view, where, score: words.filter(w => phrase.includes(w)).length })).filter(x => x.score).sort((a, b) => b.score - a.score).slice(0, 4).map(({ view, where }) => ({ view, where }));
}
