// Public record layout, as read on November 25, 2026. Fixed wording is an author
// choice. In particular, an empty declaration does not mean "no funding".
import { affiliationsOf, isPlaceholder } from './declarations.mjs';
import { lib_screen$dualStages as dualStages } from "../boot.mjs";
import { database } from './databases.mjs';
import { meshOf } from './mesh-check.mjs';

const reviewers = (subject, verb) => [
  `${subject} will be ${verb} independently by at least two people (or person/machine combination) with a process to resolve differences.`,
  `${subject} will be ${verb} by one person (or a machine) and checked by at least one other person.`,
  `${subject} will be ${verb} by one person only.`,
];
const contact = ['Authors will be contacted for further information.', 'Authors will not be contacted for further information.'];
const investigator = ['will', 'will not'].map(v => `Additional information ${v} be sought from study investigators if required information is unclear or unavailable in the study publications/reports.`);
export const PROSPERO_OPTIONS = {
  unpublished: ['Only published studies will be sought.', 'Unpublished studies will be sought.'],
  selection: reviewers('Studies', 'screened'),
  extraction: [...reviewers('Data', 'extracted'), ...contact],
  appraisal: ['Risk of bias will be assessed using: <tool>', ...reviewers('Data', 'assessed'), ...investigator],
  reportingBias: ['Risk of bias due to missing results will be assessed', 'Risk of bias due to missing results will not be assessed'],
  certainty: ['Certainty of findings will not be assessed', 'Certainty of findings will be assessed using GRADE.'],
  status: ['The review is currently planned or ongoing.'],
  publication: ['Results of the review will be published in English.'],
  funding: ["Review has no funding and no agreed support from an academic institution and is done in authors' own time."],
  peerReview: ['There has been no peer review of this planned review.'],
  conflicts: ['Declared individual interests are recorded under team member details. No additional interests are recorded for this review.'],
};
const sections = [
  ['Review title and basic details', [['title', 'Review title'], ['condition', 'Condition or domain being studied'], ['rationale', 'Rationale for the review'], ['objectives', 'Review objectives'], ['keywords', 'Keywords'], ['country', 'Country']]],
  ['Eligibility criteria', [['population', 'Population'], ['intervention', 'Intervention(s) or exposure(s)'], ['comparator', 'Comparator(s) or control(s)'], ['design', 'Study design'], ['context', 'Context']]],
  ['Timeline of the review', [['submitted', 'Date of first submission to PROSPERO'], ['timeline', 'Review timeline'], ['registeredAt', 'Date of registration in PROSPERO']]],
  ['Availability of full protocol', [['protocol', 'Availability of full protocol']]],
  ['Searching and screening', [['unpublished', 'Search for unpublished studies'], ['databases', 'Main sources that will be searched'], ['language', 'Search language restrictions'], ['limits', 'Search date restrictions'], ['otherMethods', 'Other methods of identifying studies'], ['strategy', 'Link to search strategy'], ['selection', 'Selection process'], ['otherSearching', 'Other relevant information about searching and screening']]],
  ['Data collection process', [['extraction', 'Data extraction from published articles and reports'], ['appraisal', 'Study risk of bias or quality assessment'], ['reportingBias', 'Reporting bias assessment'], ['certainty', 'Certainty assessment']]],
  ['Outcomes to be analysed', [['primary', 'Main outcomes'], ['additionalOutcomes', 'Additional outcomes']]],
  ['Planned data synthesis', [['synthesis', 'Strategy for data synthesis']]],
  ['Current review stage', [['stage', 'Stage of the review at this submission'], ['status', 'Review status'], ['publication', 'Publication of review results']]],
  ['Review affiliation, funding and peer review', [['team', 'Review team members'], ['contact', 'Named contact'], ['affiliation', 'Review affiliation'], ['funding', 'Funding source'], ['peerReview', 'Peer review']]],
  ['Additional information', [['additional', 'Additional information'], ['conflicts', 'Review conflict of interest'], ['mesh', 'Medical Subject Headings']]],
  ['Similar reviews', [['similar', 'Check for similar records already in PROSPERO']]],
];
export const PROSPERO_2025 = sections.flatMap(([group, fields]) => fields.map(([src, label]) => ({
  id: `pr25-${src}`, src, label, group, required: !['additional', 'otherSearching'].includes(src),
  byRegistry: ['submitted', 'registeredAt'].includes(src), stage: src === 'stage', options: PROSPERO_OPTIONS[src],
})));
const strings = xs => [...new Set(xs.flat().filter(x => typeof x === 'string' && x.trim()).map(x => x.trim()))];
const lines = (...xs) => strings(xs).join('\n');
export const keywordTerms = value => strings(Array.isArray(value) ? value : String(value || '').split(/[;,]/));
const words = xs => strings(xs).join(', ');
const named = x => typeof x === 'string' ? x : x?.title || x?.label || x?.name || x?.text || x?.code;
const names = xs => words((Array.isArray(xs) ? xs : []).map(named));
const pair = (v, from) => typeof v === 'string' && v.trim() ? [v.trim(), from] : null;
const opt = PROSPERO_OPTIONS;
const yn = (value, yes, no) => value === true ? yes : value === false ? no : '';
export const criterionElements = ['population', 'intervention', 'comparator', 'design', 'report', 'other'];
const active = c => c?.text && !c.withdrawn && !c.withdrawnAt && c.status !== 'withdrawn' && !/^\s*\[?withdrawn\b/i.test(c.text);
function registryDatabase(run) {
  const name = run.source || '';
  const stem = name.split(/[ _]/, 1)[0];
  const db = database(run.database) || database(name) || database(stem);
  if (db?.id === 'wos') return 'SCIE';
  if (db?.id === 'cochrane') return 'CENTRAL';
  return db?.name || '';
}
function otherMethod(r) {
  if (/^reference list/i.test(r.source)) return 'Reference list checking';
  if (r.kind === 'website') return 'Website searching';
  if (r.kind === 'organisation') return 'Contact with organizations';
  if (/^other sources\b/i.test(r.source) || r.kind === 'other') return 'Other sources';
  if (r.kind === 'citation' || r.citationSearch || /citation.chas|citation.search/i.test(r.source)) return [r.direction, 'citation searching'].filter(Boolean).join(' ');
  if (/hand.?search|expert contact|contact.*expert/i.test([r.method, r.source].join(' '))) return /expert/i.test([r.method, r.source].join(' ')) ? 'Expert contact' : 'Hand search';
  return '';
}
function criteriaValues(criteria, pico) {
  const out = {};
  for (const key of criterionElements.slice(0, 4)) {
    const rows = criteria.filter(c => c.element === key);
    const inc = rows.filter(c => c.kind !== 'exclude').map(c => c.text);
    const exc = rows.filter(c => c.kind === 'exclude').map(c => c.text);
    const base = pico[key] || (key === 'design' ? pico.designs : '');
    const tags = pico[key + 'Tags'];
    out[key] = pair(lines(Array.isArray(tags) && words(tags), key === 'design' && base,
      'Included: ' + (lines(base, inc) || '[Confirm inclusion criteria]'),
      'Excluded: ' + (lines(exc) || '[Confirm exclusion criteria]')), 'protocol.pico, protocol.criteria');
  }
  out.context = pair(pico.context, 'protocol.pico.context');
  return out;
}
function teamValues(s) {
  const p = s.paper || {}, reg = s.registration || {}, d = s.declarations || {};
  const authors = p.authors || [], actual = authors.filter(a => a?.name && !isPlaceholder(a));
  const person = actual.find(a => a.name === reg.guarantor || a.id && a.id === reg.guarantor) ||
    actual.find(a => a.corresponding || a.name === p.correspondingAuthor);
  const details = a => {
    if (!a?.name || isPlaceholder(a)) return a?.name || '[Add author]';
    const coi = (d.conflicts || []).find(c => c.author === a.name || (a.id && c.author === a.id));
    return [a.name, a.orcid || '[Confirm ORCID]', a.email || '[Add email]', affiliationsOf(a).join(', ') || '[Add affiliation]',
      a.country || '[Confirm country]', coi?.kind === 'none' ? 'No conflict of interest declared.' : coi?.text || '[Declare interests]'].join(', ');
  };
  return {
    team: pair(authors.map(details).join('\n'), 'paper.authors, declarations.conflicts'),
    contact: pair(person && lines(person.name, person.email || '[Add contact email]'), 'paper.authors, registration.guarantor'),
    affiliation: pair(reg.affiliation || words(person ? affiliationsOf(person) : actual.flatMap(affiliationsOf)), 'registration.affiliation, paper.authors'),
  };
}
/** Source pairs have the same contract as the other registration forms. */
export function currentSources(s, common) {
  const p = s.protocol || {}, pico = p.pico || {}, reg = s.registration || {}, paper = s.paper || {};
  const st = s.settings || {}, decl = s.declarations || {}, strategy = s.searchStrategy || {};
  const criteria = (p.criteria || []).filter(active), searches = (s.searches || []).filter(r => !r.previousVersion && !r.exploratory && r.status !== 'failed');
  const change = s.synthesis?.change, keywords = keywordTerms(paper.keywords);
  const mesh = words(keywords.map(k => meshOf(s.meshChecks, k)).filter(m => ['descriptor', 'entry'].includes(m.status)).map(m => m.name));
  const dual = dualStages(s);
  const selection = st.dualScreening == null ? '' : dual.ta === dual.ft ? opt.selection[dual.ta ? 0 : 2] :
    lines('Title and abstract screening: ' + opt.selection[dual.ta ? 0 : 2], 'Full-text screening: ' + opt.selection[dual.ft ? 0 : 2]);
  const extra = (s.outcomes || []).filter(o => o.id !== 'primary').map(o => o.name);
  const sources = searches.filter(r => !otherMethod(r)).map(registryDatabase);
  const databases = words(sources);
  const start = reg.startAt || p.startAt, end = reg.endAt || p.endAt;
  const additional = strings([...extra, change?.responderSensitivity && 'Responder proportions and risk ratios', change?.sae && 'Serious adverse events']);
  const dbLimits = lines(searches.map(r => {
    const limits = r.dateLimits || r.dateLimit || {};
    const start = r.dateFrom || limits.from, end = r.dateTo || limits.to;
    const range = typeof limits === 'string' ? limits : words([start && 'from ' + start, end && 'through ' + end]);
    return range && registryDatabase(r) + ': ' + range;
  }));
  const indications = criteria.flatMap(c => {
    if (Array.isArray(c.indications)) return c.indications.map(named);
    const list = /\bindications?\b[^().:]{0,80}(?:\(([^()]+)\)|:\s*([^\n.]+))/i.exec(c.text);
    return list ? [list[1] || list[2]] : [];
  });
  const question = names(p.questions || s.researchQuestions) || p.objectives;
  return {
    ...criteriaValues(criteria, pico), ...teamValues(s),
    title: pair(p.title || paper.title, p.title ? 'protocol.title' : 'paper.title'),
    condition: pair(pico.condition || names(p.indications) || lines(indications) || pico.population, 'protocol.pico, protocol.indications, protocol.criteria, meshChecks'),
    rationale: pair(p.rationale || p.background, 'protocol'), objectives: pair(question, 'protocol.questions, researchQuestions, protocol.objectives'),
    keywords: common.keywords, country: common.country || pair(words((paper.authors || []).map(a => a.country)), 'paper.authors.country'),
    submitted: pair(reg.submittedAt, 'registration.submittedAt'), registeredAt: common.registeredAt,
    timeline: pair(lines('Start: ' + (start || '[Add start date]'), 'End: ' + (end || '[Add end date]')), 'registration.startAt, registration.endAt, protocol'),
    protocol: pair(reg.protocol?.url || reg.protocol?.doi || (reg.protocol?.file && 'A full protocol is available.') || reg.protocol?.why || reg.protocolUrl || p.url || '[Confirm protocol availability or upload]', 'registration.protocolUrl, protocol'),
    unpublished: pair(yn(st.unpublishedStudies, opt.unpublished[1], opt.unpublished[0]) || (sources.some(v => ['ClinicalTrials.gov', 'WHO ICTRP'].includes(v)) && criteria.some(c => /registry.{0,45}results|results.{0,45}registr/i.test(c.text)) && opt.unpublished[1]), 'settings.unpublishedStudies, searches, protocol.criteria'),
    databases: pair(databases, 'searches'), language: pair(strategy.language || pico.language, 'searchStrategy.language, protocol.pico.language'),
    limits: pair(dbLimits || strategy.dateLimits || strategy.limits, 'searches, searchStrategy'),
    otherMethods: pair(words(searches.map(otherMethod)) || 'None', 'searches'),
    strategy: pair(reg.strategyUrl || (searches.some(r => r.query) ? 'See attached search strategy. [Upload search strategy or add registry link]' : ''), 'registration.strategyUrl, searches'),
    selection: pair(selection, 'settings.dualScreening'),
    extraction: pair(lines(yn(st.dualExtraction, opt.extraction[0], opt.extraction[2]), yn(st.contactAuthors, ...contact)), 'settings'),
    appraisal: pair(lines(common.appraisal && 'Risk of bias will be assessed using: ' + common.appraisal[0],
      yn(st.dualAppraisal, opt.appraisal[1], opt.appraisal[3]), yn(st.contactInvestigators, ...investigator)), 'appraisalTool, settings'),
    reportingBias: pair(yn(st.reportingBias, ...opt.reportingBias), 'settings.reportingBias'),
    certainty: pair(yn(st.certaintyAssessment, opt.certainty[1], opt.certainty[0]) || (Object.keys(s.grade || {}).length || change?.certainty ? opt.certainty[1] : ''), 'settings.certaintyAssessment, grade, synthesis.change.certainty'),
    primary: pair(lines(pico.outcome || (s.outcomes || []).find(o => o.id === 'primary')?.name, change ? 'Effect measure: SMCR' : st.measure && 'Effect measure: ' + st.measure), 'protocol.pico.outcome, outcomes, settings, synthesis.change'),
    additionalOutcomes: pair(additional.map((v, i) => `${i + 1}. ${v}`).join('\n'), 'outcomes, synthesis.change'),
    synthesis: pair(change ? change.model || 'Multilevel random-effects model' : common.synthesis?.[0], change ? 'synthesis.change' : 'settings'),
    status: pair(reg.reviewStatus || (['planned', 'ongoing'].includes(reg.status) && opt.status[0]), 'registration.reviewStatus, registration.status'), publication: pair(decl.publication || (decl.publicationLanguage === 'English' && opt.publication[0]), 'declarations'),
    funding: decl.noFunding ? pair(opt.funding[0], 'declarations.noFunding') : common.funding,
    peerReview: pair(decl.peerReview === false ? opt.peerReview[0] : decl.peerReview, 'declarations.peerReview'),
    conflicts: pair(decl.reviewConflicts || (decl.noAdditionalInterests === true && opt.conflicts[0]), 'declarations'),
    additional: pair(decl.aiUse, 'declarations.aiUse'),
    mesh: pair(mesh || (words(keywords) && words(keywords) + ' [Confirm MeSH headings]'), mesh ? 'paper.keywords, meshChecks' : 'paper.keywords'),
    similar: pair((reg.similarReviews || []).map(r => [r.id || r.url, r.title, r.difference || '[Add reason this review differs]'].filter(Boolean).join(', ')).join('\n'), 'registration.similarReviews'),
  };
}
