// What in a project belongs to the person using it, not to the review (30 Nov 2026): the one list an anonymous copy empties
// (tools/lykos-share-copy.mjs, the MCP files action share_copy) and the groundwork for user profiles (work queue row 85), where these
// would move to each person's own record. A new section a person's own use fills goes here, or a copy hands it on.
/** Sections a person's own use fills: emptied in a copy (the app gives each its default on open). */
export const PERSONAL_SECTIONS = ['threads', 'todos', 'notes', 'projectNotes', 'manuscriptComments', 'aiCalls', 'aiProposalLedger',
  'modelInstructions', 'notifications', 'jobs', 'autoSync', 'journal', 'noteTemplates', 'reading', 'milestones'];
/** Top-level keys taken out whole: who used the project, what the models cost, which chat was open. */
export const PERSONAL_KEYS = ['activeChatId', 'aiCallTotals', 'aiKindTotals', 'aiModelTotals', 'aiUsageStartedAt', 'importWatch', 'journalMany'];
/** The settings a copy keeps: none of the reviewer's own (name, initials, mirrors), each set empty. */
export const ANONYMOUS_SETTINGS = { reviewerName: '', reviewerInitials: '' };

/** The project without its user: the personal sections emptied, the personal keys removed, the settings cleared. Answers a new object. */
export function scrubbed(state) {
  const out = { ...state };
  for (const k of PERSONAL_SECTIONS) if (k in out) out[k] = Array.isArray(out[k]) ? [] : (out[k] && typeof out[k] === 'object' ? {} : null);
  for (const k of PERSONAL_KEYS) delete out[k];
  out.settings = { ...ANONYMOUS_SETTINGS };
  return out;
}
