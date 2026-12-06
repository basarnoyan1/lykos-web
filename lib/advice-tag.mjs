// An advice item's tag, in words (Registered, Data-driven, Proposed, post hoc …): apart from lib/analysis-advisor.mjs so a page that only
// draws advice (lib/advisor-view.mjs, the Summary page) does not carry the advisor.
export const adviceTag = i => i.status === 'not-applicable' ? 'Not applicable' : i.origin === 'registered' ? 'Registered'
  : i.origin === 'plan' ? 'In the plan' : i.origin === 'kept' ? 'Kept, post hoc' : i.posthoc ? 'Proposed, post hoc' : i.status === 'propose' ? 'Proposed' : 'Data-driven';
