// The Advisor for the Summary page (plan §4.15j, "Advisor"), apart from lib/results-page.mjs so the app's start-up graph does not carry it:
// resultsSnapshot imports this when it exports. The advice reads the whole project (lib/analysis-catalog.mjs), which the page does not
// hold, so it is made here, as the app's Analysis › Advisor makes it, and the page draws it with the same code (lib/advisor-view.mjs).

/** { catalog: { plan: { registered, source }, changePlan }, plan, outcomes, change }, or null when the advisor cannot read the project. */
export async function advisorPart(s) {
  const [cat, opp] = await Promise.all([import('./analysis-catalog.mjs'), import('./analysis-opportunities.mjs')]);
  const catalog = cat.catalogFromState(s), plan = opp.planOpportunities(catalog);
  const outcomes = catalog.outcomes.filter(o => o.rows.length).map(o => ({ o, a: opp.adviseOutcome(catalog, o.id) })).filter(x => x.a)
    .map(({ o, a }) => ({ o: { id: o.id, label: o.label || '' }, a: { advice: a.advice } }));
  let change = null;
  if (catalog.changePlan) {
    // the change review's advice, as views/analysis-advisor.mjs changeAdviceSoon makes it (Explore's worker in the app, this thread in Node)
    const [records, run, explorer, asker] = await Promise.all([import('./change-records.mjs'), import('./change-run.mjs'), import('./change-explore.mjs'), import('./explore-run.mjs')]);
    try {
      const inputs = records.changeInputsKnown(s) || await run.changeInputsInParts(s) || records.changeInputs(s);
      const r = inputs && explorer.primaryOf(inputs);
      if (r?.prim?.length) change = await asker.changeAdviceSoon(r.prim, r.plan, { registered: catalog.plan.registered });
    } catch (error) { change = { error: String(error?.message || error).slice(0, 200) }; }
  }
  return { catalog: { plan: { registered: !!catalog.plan.registered, source: catalog.plan.source || '' }, changePlan: !!catalog.changePlan }, plan, outcomes, change };
}
