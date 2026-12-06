import { lib_cells$cellAt as cellAt, lib_cells$loadProofs as loadProofs, lib_cells$proofOf as proofOf, lib_cells$valueOf as valueOf } from "../boot.mjs";
// Unresolved reviews in priority order for the Screening and Extraction pages and the assistant.
function extractionItems(state) {
  const items = [];
  for (const [key, proposal] of Object.entries(state.proposals || {})) {
    if (!key.includes(':')) continue;
    const at = cellAt(state, key), accepted = at && valueOf(state, at);
    const reasons = [];
    if (proposal.availability === 'conflicting') reasons.push('Conflicting extraction evidence');
    if (accepted && String(accepted.reported) !== String(proposal.value)) reasons.push('Proposal differs from accepted value');
    if (proposal.availability === 'present' && !proposal.evidence?.length) reasons.push('No source locator');   // lint-cells: not a value entry (a proposal)
    if (reasons.length) items.push({
      key, reasons, priority: reasons.length,
      // the accepted value's evidence is its proof: adjudicationPage reads it for the page it hands out (lib/cells.mjs loadProofs)
      accepted: accepted ? { value: accepted.reported } : null,
      proposal: { value: proposal.value, evidence: proposal.evidence || [], rationale: proposal.rationale || '' },   // lint-cells: not a value entry (a proposal)
      action: 'Review in Extraction; no automatic acceptance.',
    });
  }
  return items;
}

function screeningItems(state, stage) {
  const items = [];
  for (const paper of state.papers || []) {
    const reviews = Object.entries(state.dual?.[stage]?.[paper.id] || {})
      .filter(([who, review]) => who.trim() && ['include', 'exclude'].includes(review.decision));
    const final = state[stage === 'ft' ? 'fulltext' : 'screening']?.[paper.id];
    const reasons = [];
    if (new Set(reviews.map(([, review]) => review.decision)).size > 1 && !final?.resolved) reasons.push('Independent reviewers disagree');
    if (reviews.some(([, review]) => review.needsCriteriaReview) || final?.needsCriteriaReview) reasons.push('Criteria changed; reviews require reassessment');
    if (reviews.length === 1) reasons.push('Second independent human review missing');
    if (reasons.length) items.push({
      paperId: paper.id, label: paper.label || paper.title, reasons, priority: reasons.length,
      reviews: reviews.map(([reviewer, review]) => ({ reviewer, ...structuredClone(review) })),
      final: final || null, action: 'Review in Screening; AI cannot satisfy a human checkpoint.',
    });
  }
  return items;
}

export function adjudicationItems(state, stage) {
  if (!['ta', 'ft', 'extraction'].includes(stage)) throw new Error('Choose title/abstract, full-text or extraction review.');
  const items = stage === 'extraction' ? extractionItems(state) : screeningItems(state, stage);
  return items.sort((a, b) => b.priority - a.priority);
}

/** The assistant reads one bounded page. The app can iterate the same ordered items once. */
/** adjudicationQueue with each extraction item's accepted evidence, read from its proof: the page the assistant reads. */
export async function adjudicationPage(state, opts = {}) {
  const page = adjudicationQueue(state, opts);
  for (const it of page.items) {
    const r = it.accepted && cellAt(state, it.key);
    if (!r) continue;
    await loadProofs(state, r.study);
    it.accepted.evidence = proofOf(state, r)?.evidence ?? [];
  }
  return page;
}

export function adjudicationQueue(state, { stage = 'ta', limit = 30, offset = 0, target } = {}) {
  const items = adjudicationItems(state, stage);
  const matches = target ? items.filter(i => (i.key || i.paperId) === target) : items;
  const start = Math.max(0, Math.floor(Number(offset) || 0));
  const size = Math.min(100, Math.max(1, Math.floor(Number(limit) || 30)));
  return { stage, total: matches.length, offset: start, items: matches.slice(start, start + size),
    nextOffset: start + size < matches.length ? start + size : null,
    note: 'Queues prioritize observable disagreements and missing evidence; they do not resolve decisions.' };
}
