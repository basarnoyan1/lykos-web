// The run's list of analyses for the Summary page (plan §4.15j, "Syntheses"), apart from lib/results-page.mjs so the app's start-up graph does
// not carry it: resultsSnapshot imports this when it exports. The page cannot fit a model or start a worker, so what a press shows is made
// here: each figure of the list (and each of its groups) as SVG in the screen style, and the design power curves, simulated once with the
// designs' own seeds (the same numbers as the app's Syntheses › Change).

const WIDTH = 720;

/** The list (`groups`, from changeListNow) with its figures and power curves: { groups, figures: { code: { '' | group: { svg, rows } } }, power }, or null. */
export async function synthesesPart(s, groups, studyIdOf = new Map()) {
  if (!groups?.length) return null;
  const [records, run, fig] = await Promise.all([import('./change-records.mjs'), import('./change-run.mjs'), import('./figure-style.mjs')]);
  await run.changeReady(s, 'effects');
  const style = fig.figureTokens(null, { medium: 'screen', chart: 'forest' }), figures = {};
  for (const x of groups.flatMap(g => g.items).filter(i => i.figure !== false)) {
    const one = {};
    for (const group of ['', ...(x.groups || [])]) {
      await new Promise(r => setTimeout(r, 0));   // a task of its own for each figure: the app's thread answers between them
      try {
        const f = await records.changeFigure(s, x.code, { style, group, width: WIDTH });
        one[group] = f.error ? { error: f.error } : { svg: f.svg, rows: f.rows.map(r => ({ label: r.label, paperId: r.paperId ? studyIdOf.get(r.paperId) || r.paperId : null })) };
      } catch (err) { one[group] = { error: String(err?.message || err).slice(0, 200) }; }
    }
    figures[x.code] = one;
  }
  return { groups, figures, power: await powerOf(groups) };
}

/** The primary pool's design power: each design with its result ({ reason } when it could not be run). In the app the worker runs them (and keeps them); in Node, this thread. */
async function powerOf(groups) {
  const designs = groups.flatMap(g => g.items).find(x => x.code === 'SMCR')?.powerDesigns || [];
  if (!designs.length) return [];
  const run = typeof Worker !== 'undefined' ? (await import('./power-run.mjs')).runPower : (await import('./power-simulation.mjs')).simulatePower;
  const out = [];
  for (const d of designs) {
    let result = null;
    if (!d.reason && d.method !== 'EE') { try { result = await run(d); } catch (err) { result = { reason: `Power calculation failed. ${err?.message || err}` }; } }
    out.push({ design: d, ...(result ? { result } : {}) });
  }
  return out;
}
