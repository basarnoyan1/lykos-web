// Eligibility is directional: an exclusion criterion that holds disqualifies a record.
// Grouping criteria describe it. Only explicit evidence against the active rules can
// support a definite recommendation. No output of this module is a screening vote.
import { designCriterion, phaseReviewReasons } from './screen-design.mjs';
import { fold } from './quotes.mjs';
import { lib_rules_key$criteriaAt as criteriaAt, lib_rules_key$rulesKey as rulesKey, lib_rules_key$sameRules as sameRules } from "../boot.mjs";

import { containsScreeningQuote, recommendationFor } from './screen-confidence.mjs';

export function criterionInstruction(r) {
  const rubric = [r.question && r.text !== r.question ? r.text : '', r.yes ? 'Yes: ' + r.yes : '', r.no ? 'No: ' + r.no : ''].filter(Boolean);
  return (r.kind || 'include') + ' ' + r.id + ': ' + (r.question || r.text) + (rubric.length ? ' (' + rubric.join(' / ') + ')' : '');
}
export const screeningSourceKey = record => rulesKey([record?.title || '', record?.abstract || '']);
const liveRule = r => r?.id && (r.question || r.text);
const eligibleRule = (r, met) => met === (r.kind === 'exclude' ? 'no' : 'yes');
const answerOf = met => met === true ? 'yes' : met === false ? 'no' : ['yes', 'no'].includes(met) ? met : 'unclear';
const idsText = ids => ids.slice(0, 3).join(', ') + (ids.length > 3 ? ' and ' + (ids.length - 3) + ' more' : '');

// Keep punctuation and numbers intact and require a whole word boundary. A fragment
// of “nonrandomized” cannot support a claim that the design was “randomized”.
function sourceHas(quote, text) {
  const q = fold(quote);
  return q.length >= 8 && containsScreeningQuote(text, q);
}

/** Check supplied answers against the exact excerpt the model saw. A missing rule,
 * a duplicate, or a claim without its quote stays visible as unresolved. */
export function checkedCriteria(reply, rules, source) {
  const seen = new Map(), text = fold(source);
  for (const answer of Array.isArray(reply) ? reply : []) {
    const id = String(answer?.id || '');
    seen.set(id, seen.has(id) ? null : answer);
  }
  return rules.filter(liveRule).map(rule => {
    const id = String(rule.id), a = seen.get(id);
    if (!a) return { id, met: 'unclear', note: seen.has(id) ? 'Conflicting or repeated answers' : 'Not assessed' };
    const met = answerOf(a.met), quote = String(a.quote || '').replace(/\s+/g, ' ').trim();
    const grounded = quote.length <= 500 && sourceHas(quote, text);
    if (met !== 'unclear' && !grounded) {
      const clipped = quote.length >= 8 && quote.length <= 500 && text.includes(fold(quote));
      return { id, met: 'unclear', note: clipped ? 'Check the complete wording and any negation around this excerpt' : 'No matching quote in record' };
    }
    return { id, met, note: String(a.note || '').slice(0, 120), ...(grounded ? { quote } : {}), ...(grounded && met === 'unclear' && ['yes', 'no'].includes(a.lean) ? { lean: a.lean } : {}) };
  });
}

export function criterionVerdict(checks, rules) {
  const byId = new Map(checks.map(c => [String(c.id), answerOf(c.met)]));
  const active = rules.filter(r => liveRule(r) && r.kind !== 'group');
  if (active.some(r => { const met = byId.get(String(r.id)); return met && met !== 'unclear' && !eligibleRule(r, met); })) return 'exclude';
  if (active.length && active.every(r => eligibleRule(r, byId.get(String(r.id))))) return 'include';
  return 'uncertain';
}

// Retain the underlying model answers and citations. Resolve a disputed design
// against the primary report before presenting a design-based exclusion.
export function routeDesignExclusion(proposal, rules, source) {
  if (proposal?.verdict !== 'exclude') return proposal;
  const candidates = new Set(proposal.exclusionCandidates || []);
  for (const c of proposal.criteria || []) {
    const r = rules.find(r => r.id === c.id);
    if (r && r.kind !== 'group' && ['yes', 'no'].includes(c.met) && !eligibleRule(r, c.met)) candidates.add(r.id);
  }
  const decisive = candidates.size ? rules.filter(r => candidates.has(r.id)) : rules.filter(r => r.kind !== 'group');
  if (!decisive.length || !decisive.every(designCriterion)) return proposal;
  const designReview = phaseReviewReasons(source);
  if (!designReview.length) return proposal;
  return { ...proposal, verdict: 'uncertain', reviewRequired: true, screeningOutcome: 'check-design', designReview, triageNote: designReview.join(' ') };
}

/** The same projection for the queue, inspector, assistant and bulk preview. Rules
 * are the rules of this project or scenario; old projects need no migration. */
export function screenRecommendation(proposal, rules, record, stage = 'ta') {
  const result = (level, ...reasons) => recommendationFor(level, reasons.filter(Boolean));
  if (!proposal) return result('unclear', 'No AI assessment');
  const stageRules = criteriaAt(rules, stage);
  const active = stageRules.filter(r => liveRule(r) && r.kind !== 'group');
  if (!active.length) return result('unclear', 'No eligibility criteria for this stage');
  if (new Set(active.map(r => String(r.id))).size !== active.length) return result('unclear', 'Criterion identifiers are repeated');
  if (/^abstract-screening-v[123](?:\.|$)/.test(proposal.screeningVersion || proposal.jev?.screeningVersion || '')) return result('unclear', 'An earlier model used a fixed screening protocol. Reassess against this project’s criteria');
  const stamp = proposal.rulesSnapshot || proposal.fingerprint;
  if (proposal.stale || stamp && !sameRules(stamp, stageRules)) return result('unclear', 'The eligibility criteria have changed');
  if (proposal.sourceSnapshot && proposal.sourceSnapshot !== screeningSourceKey(record)) return result('unclear', 'The title or abstract has changed');
  if (proposal.error || proposal.screeningOutcome === 'incomplete') return result('unclear', 'The assessment is incomplete');
  const checked = routeDesignExclusion(proposal, active, record);
  if (checked.designReview?.length) return result('unclear', ...checked.designReview);
  if (proposal.disagreement || proposal.unanimity?.agreed === false || proposal.screeningOutcome === 'disagreement'
    || proposal.modelConflict || (proposal.jev?.verdict === 'exclude' && proposal.verdict === 'include') || (proposal.jev?.verdict === 'include' && proposal.verdict === 'exclude')) return result('unclear', 'The assessments disagree');
  const byId = new Map();
  for (const c of Array.isArray(proposal.criteria) ? proposal.criteria : []) {
    const id = String(c?.id || '');
    byId.set(id, byId.has(id) ? null : c);
  }
  const failed = [], supported = [], missing = [], unverified = [], possibleFailures = [], possibleSupport = [];
  let source;
  for (const r of active) {
    const id = String(r.id), c = byId.get(id), met = answerOf(c?.met);
    const grounded = c?.quote && sourceHas(c.quote, source ??= fold([record?.title || '', record?.abstract || ''].join('\n')));
    if (met === 'unclear') {
      missing.push(id);
      if (grounded && ['yes', 'no'].includes(c.lean)) (eligibleRule(r, c.lean) ? possibleSupport : possibleFailures).push(id);
      continue;
    }
    if (grounded) {
      (eligibleRule(r, met) ? supported : failed).push(id);
    } else unverified.push(id);
  }
  const reasons = [];
  if (!stamp) reasons.push('The original criteria version is unavailable');
  if (stage === 'ft') reasons.push('Only the title and abstract were assessed');
  if (!record?.abstract?.trim()) reasons.push('The abstract is missing');
  if (proposal.reviewRequired || proposal.screeningOutcome === 'advance') reasons.push(proposal.screeningOutcome === 'advance' ? 'Full-text review is needed' : 'The assessment requests reviewer confirmation');
  if (proposal.unanimity?.criteriaDisagree) return result('unclear', 'The models disagree on the eligibility criteria');
  const noQuote = unverified.length ? 'Evidence quotes need checking for ' + idsText(unverified) : '';
  const unknown = missing.length ? 'Unresolved criteria: ' + idsText(missing) : '';
  if (failed.length) {
    const phaseCheck = routeDesignExclusion({ verdict: 'exclude', exclusionCandidates: failed }, active, record);
    if (phaseCheck.designReview) return result('unclear', ...phaseCheck.designReview);
    if (proposal.verdict === 'include') return result('unclear', 'The proposed inclusion conflicts with ' + idsText(failed));
    // One clear disqualifying criterion suffices, even if unrelated rules are unknown.
    const definite = !reasons.length && proposal.verdict === 'exclude';
    return { ...result(definite ? 'definitely-exclude' : 'maybe-exclude', 'Evidence against eligibility under ' + idsText(failed), ...reasons, unknown, noQuote), criterionIds: failed };
  }
  if (possibleFailures.length) return result('maybe-exclude', 'Possible exclusion under ' + idsText(possibleFailures), ...reasons, noQuote, unknown);
  if (supported.length === active.length && proposal.verdict === 'exclude') return result('unclear', 'The proposed exclusion conflicts with the criterion evidence');
  if (proposal.verdict === 'exclude' || proposal.screeningOutcome === 'check-exclusion') return result('maybe-exclude', 'Check the proposed exclusion against the record', ...reasons, noQuote, unknown);
  if (supported.length === active.length && !reasons.length && proposal.verdict === 'include') return result('definitely-include', 'Every applicable criterion has supporting evidence');
  if (supported.length || possibleSupport.length || proposal.verdict === 'include' || proposal.screeningOutcome === 'advance') return result('maybe-include', ...reasons, unknown, noQuote, !reasons.length && !unknown && !noQuote ? 'Confirm the overall assessment' : '');
  return result('unclear', ...reasons, unknown, noQuote);
}

export function assessedProposal(reply, rules, source, record = source) {
  // Older in-flight requests returned only issues. A quoted negative about an
  // inclusion rule still carries evidence. Omissions and old exclusion-rule
  // answers had different semantics and cannot establish eligibility.
  const legacy = !Array.isArray(reply?.criteria) && Array.isArray(reply?.issues);
  const inclusionIds = legacy ? new Set(rules.filter(r => !r.kind || r.kind === 'include').map(r => String(r.id))) : null;
  const answers = legacy ? reply.issues.filter(c => inclusionIds.has(String(c?.id))) : reply?.criteria;
  const criteria = checkedCriteria(answers, rules, source), derived = criterionVerdict(criteria, rules);
  const stated = reply?.verdict;
  const modelConflict = ['include', 'exclude'].includes(stated) && ['include', 'exclude'].includes(derived) && stated !== derived;
  const verdict = modelConflict || stated != null && !['include', 'exclude'].includes(stated) ? 'uncertain' : derived;
  return routeDesignExclusion({ verdict, criteria, rulesSnapshot: rulesKey(rules), ...(modelConflict ? { modelConflict: true } : {}) }, rules, record);
}

// External agents and the assistant use the same literal-criterion contract. The
// existing screen operation records a person's instruction and remains separate.
export function prepareScreenAssessment(state, record, change) {
  const stage = change.stage || 'ta';
  if (!record || !['ta', 'ft'].includes(stage)) throw new Error('Choose a study and screening stage');
  if (change.scenario != null) throw new Error('screen_assessment applies to the main protocol');
  const rules = criteriaAt(state.protocol?.criteria, stage);
  if (!rules.some(r => liveRule(r) && r.kind !== 'group')) throw new Error('The stage needs eligibility criteria');
  if (!Array.isArray(change.criteria) || !change.criteria.length) throw new Error('Give criterion IDs with an answer and supporting quote or mark them unclear');
  if (change.rulesSnapshot && !sameRules(change.rulesSnapshot, rules)) throw new Error('The eligibility criteria have changed');
  const ids = new Set(rules.filter(liveRule).map(r => String(r.id)));
  if (change.criteria.some(a => !ids.has(String(a?.id)))) throw new Error('An assessment names a criterion outside this stage');
  const proposal = { ...assessedProposal(change, rules, [record.title || '', record.abstract || ''].join('\n'), record), sourceSnapshot: screeningSourceKey(record), tier: 'llm', model: String(change.model || 'Agent').slice(0, 120) };
  return { stage, proposal, recommendation: screenRecommendation(proposal, rules, record, stage) };
}
