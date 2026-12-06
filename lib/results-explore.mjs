// Explore's rows for the Summary page (plan §4.15j, "Explore in the page"), apart from lib/results-page.mjs so the app's start-up graph
// does not carry them: resultsSnapshot imports this when it exports.
/** Explore's inputs for the page: { rows, allRows, plan, studyNames, key, studyOf }, or null when the project has no change synthesis. */
export async function explorePart(s, studyIdOf = new Map()) {
  if (!s.synthesis?.change) return null;
  const { changeInputs } = await import('./change-records.mjs');
  const i = changeInputs(s);
  if (!i?.rows) return null;
  const ids = new Set([...(i.rows.arms || []), ...(i.allRows?.arms || [])].map(r => r.paper_id).filter(Boolean));
  const studyOf = Object.fromEntries([...ids].map(id => [id, studyIdOf.get(id) || id]));
  return { rows: i.rows, ...(i.allRows ? { allRows: i.allRows } : {}), plan: withoutWho(i.plan), studyNames: i.studyNames, key: `page|${i.key}`, studyOf };
}
// who decided a scale stays out of the plan the page holds (a scale decision's `by`); the questions read what was decided, never who.
// Only the scales' decisions are touched: elsewhere in the plan a key of that name is the plan's own (a subgroup's `by` is its field, a row
// exclusion's `source` its outcome and arm: the first version took those too and Explore refused the plan, 30 Nov 2026)
const withoutWho = plan => (plan?.scales ? { ...plan, scales: Object.fromEntries(Object.entries(plan.scales).map(([c, d]) => [c, d && typeof d === 'object' ? Object.fromEntries(Object.entries(d).filter(([k]) => k !== 'by')) : d])) } : plan);
