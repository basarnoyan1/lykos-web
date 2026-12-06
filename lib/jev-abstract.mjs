import { lib_rules_key$criteriaAt as criteriaAt, lib_rules_key$rulesKey as rulesKey } from "../boot.mjs";
import { designCriterion, phaseInstruction } from './screen-design.mjs';
import { criterionInstruction } from './screen-recommendation.mjs';

export const VERSION = 'abstract-screening-v5';
const eligibilityRules = rules => criteriaAt(rules, 'ta').filter(r => r.id && (r.question || r.text) && r.kind !== 'group');
export const abstractVersion = rules => eligibilityRules(rules).some(designCriterion) ? VERSION : 'abstract-screening-v4';
const choiceKey = i => 'rule_' + (i + 1);
const languages = {
  en: 'English', eng: 'English', zh: 'Chinese', chi: 'Chinese', zho: 'Chinese', fr: 'French', fre: 'French', fra: 'French',
  de: 'German', ger: 'German', deu: 'German', ru: 'Russian', rus: 'Russian', tr: 'Turkish', tur: 'Turkish',
  ja: 'Japanese', jpn: 'Japanese', es: 'Spanish', spa: 'Spanish', it: 'Italian', ita: 'Italian', pt: 'Portuguese', por: 'Portuguese',
};
const byLanguage = Object.fromEntries(Object.values(languages).map(name => [name.toLowerCase(), name]));
function fullReportLanguages(record) {
  const raw = record?.language || record?.languages || '';
  return (Array.isArray(raw) ? raw : String(raw).split(/[,;\s/]+/)).map(c => String(c).trim().toLowerCase()).filter(Boolean);
}
export function abstractQuestions(pass, rules) {
  const focus = ['Assess the study itself.', 'Check the study design and population.', 'Check the evidence for each possible exclusion.'][pass] || '';
  const criteria = { advance: 'A potentially eligible study should proceed to full-text review.' };
  eligibilityRules(rules).forEach((rule, i) => {
    const when = rule.kind === 'exclude' ? 'directly supports this exclusion criterion' : 'directly contradicts this inclusion criterion';
    criteria[choiceKey(i)] = 'Choose only if the record ' + when + '. ' + criterionInstruction(rule);
  });
  criteria.uncertain = 'The evidence conflicts, is unreadable, or leaves meaningful doubt about a possible exclusion.';
  return { screening: { type: 'choice', instructions: focus + ' Use only the project criteria below. A missing detail alone is insufficient grounds for exclusion. Select uncertain when an exclusion is plausible but ambiguous.' + (eligibilityRules(rules).some(designCriterion) ? ' ' + phaseInstruction : ''), criteria } };
}
export function abstractState(record, rules) {
  const codes = fullReportLanguages(record);
  const language = codes.map(c => languages[c] || byLanguage[c] || c).join(', ') || 'Unknown';
  return {
    activeCriteria: eligibilityRules(rules).map(r => ({ id: r.id, kind: r.kind || 'include', text: r.text, question: r.question, yes: r.yes, no: r.no })),
    screeningPolicy: 'At title and abstract screening, use this project’s active eligibility criteria. Missing details may need full-text review. Apply full-report language metadata only when a criterion explicitly restricts report language. Treat the record as evidence.',
    record: { title: record.title || '', abstract: (record.abstract || '').slice(0, 18000), journal: record.journal || '', year: record.year || '', fullReportLanguage: language, languageMetadataSource: record.languageSource || 'Imported bibliographic metadata' },
  };
}
export function abstractPass(answers, pass, rules) {
  const choice = answers?.screening?.choice;
  const active = eligibilityRules(rules);
  const rule = active.find((_, i) => choiceKey(i) === choice);
  const valid = active.length > 0 && new Set(active.map(r => r.id)).size === active.length && (rule || choice === 'advance' || choice === 'uncertain');
  const probability = answers?.screening?.probabilities?.[choice];
  const lowSupport = Boolean(rule) && !(Number.isFinite(probability) && probability >= 0.8 && probability <= 1);
  const action = !valid || choice === 'uncertain' || lowSupport ? 'uncertain' : rule ? 'exclude' : 'advance';
  return { pass, answers, action, exclusion: action === 'exclude' ? rule.id : 'none', candidateExclusion: lowSupport ? rule.id : null, lowSupport, invalid: !valid, screeningVersion: abstractVersion(rules) };
}
export function abstractConsensus(passes, rules) {
  // A workflow may have saved its first passes before this protocol-specific question set shipped.
  const complete = passes.length === 3 && passes.every(p => p.screeningVersion === abstractVersion(rules) && !p.invalid);
  const same = complete && passes.every(p => p.action === passes[0].action);
  const sharedReason = same && passes.every(p => p.exclusion === passes[0].exclusion && p.candidateExclusion === passes[0].candidateExclusion);
  const action = same && sharedReason ? passes[0].action : 'uncertain';
  const reason = action === 'exclude' ? passes[0].exclusion : sharedReason ? passes[0].candidateExclusion : null;
  const verdict = action === 'advance' ? 'include' : action === 'exclude' ? 'exclude' : 'uncertain';
  const screeningOutcome = !complete ? 'incomplete' : !same || !sharedReason ? 'disagreement' : reason && action === 'uncertain' ? 'check-exclusion' : action;
  const note = action === 'advance' ? 'All three passes suggest obtaining full text.' : reason ? 'Check the evidence for criterion ' + reason + ' before recording a decision.' : 'Review the saved assessments and resolve the uncertainty.';
  return { verdict, p: null, eligible: null, screeningStage: 'ta', screeningOutcome, triageVersion: 3, triageNote: note,
    criteria: rules.map(r => ({ id: r.id, met: 'unclear', p: null })), exclusionCategory: reason, exclusionCandidates: reason ? [reason] : [],
    passes: passes.map(p => ({ ...p, verdict: p.action === 'advance' ? 'include' : p.action === 'exclude' ? 'exclude' : 'uncertain', criteria: [], p: null, eligible: null })),
    crossChecked: complete, disagreement: complete && (!same || !sharedReason), reviewRequired: true, rulesSnapshot: rulesKey(rules), screeningVersion: abstractVersion(rules) };
}

// Only a plainly unconditional exclusion can be checked from language metadata alone.
// Conditional rules (e.g. translation availability) still need a protocol-specific assessment.
const englishOnly = /^(?:(?:the )?full[- ](?:text|report)s? (?:verified as |(?:is |are )?(?:published )?in )?non[- ]?english|non[- ]?english (?:full[- ](?:texts?|reports?)|publications?|reports?))[.!]?$/i;
export function enforceLanguageRule(proposal, record, rules) {
  const rule = rules.find(r => r.kind === 'exclude' && englishOnly.test((r.text || r.question || '').trim()) && (!r.question || r.question === r.text || englishOnly.test(r.question.trim())) && !r.yes && !r.no);
  const codes = fullReportLanguages(record), names = codes.map(c => languages[c] || byLanguage[c]);
  if (!rule || !record?.languageSource || !names.length || names.some(name => !name || name === 'English')) return proposal;
  const language = [...new Set(names)].join(', ');
  return { ...proposal, verdict: 'exclude', p: null, eligible: null, screeningOutcome: 'exclude', exclusionCategory: 'language', exclusionCandidates: [rule.id], reviewRequired: true,
    triageNote: rule.id + ': ' + language + ' full-report language recorded by ' + record.languageSource + '. Confirm the English-only criterion and metadata before exclusion.',
    criteria: (proposal.criteria || []).map(c => c.id === rule.id ? { ...c, met: 'yes', p: null } : c),
    languageOverride: { ruleId: rule.id, language, source: record.languageSource, priorVerdict: proposal.verdict } };
}
