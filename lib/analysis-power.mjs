// Design power (Syntheses › Change, "Design power"): each planning design's power curve. In lib, not views, because the Summary page shows it
// too (plan §4.15j, "Syntheses"): there `results` hands the curves the export simulated, since the page starts no worker.
import { meanPower } from './power.mjs';
import { pooledPowerDesign } from './power-design.mjs';
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_ui_components$disclosure as disclosure } from "../boot.mjs";
import { cellTable, tableId, wireDataTables } from './data-table.mjs';

const pct = v => `${(100 * v).toFixed(1)}%`;
const note = s => `<p class="meta">${esc(s)}</p>`;
// a power curve is a results table like the page's others (lib/data-table.mjs): the null row first, then each true effect
function table(d, rows, simulated, key = '') {
  return cellTable({ cls: 'an-res an-power-table', id: tableId('an-power', d.title, key), label: `${d.title} power curve`, file: `${d.title} power curve`,
    head: [{ label: `True effect (${d.unit})` }, { label: 'Rejection probability' }, ...(simulated ? [{ label: '95% Monte Carlo interval' }] : [])],
    rows: rows.map(({ effect, power, ci }, i) => ({ pinned: i === 0, cells: [{ html: `${esc(effect)}${i === 0 ? ' (null)' : ''}`, sort: Number(effect) }, { html: pct(power), sort: power },
      ...(simulated ? [ci ? { html: `${pct(ci[0])} to ${pct(ci[1])}`, sort: ci[0] } : ''] : [])] })) });
}
function simulationHtml(d, r) {
  if (r.reason) return note(r.reason);
  const h = r.heterogeneity, clustered = d.test === 'CR2';
  const terms = clustered
    ? `Trial and outcome REML variance components ${h.trial.toPrecision(3)} and ${h.outcome.toPrecision(3)}. Each draw refits the nested model and trial-clustered CR2 Satterthwaite test.`
    : `Generating between-study variance τ² = ${h.trial.toPrecision(3)}. Each draw re-estimates heterogeneity.`;
  return note(`Conditional normal effect-level simulation with fixed sampling variances. ${terms}`)
    + r.scenarios.map(s => {
      const within = clustered ? `Within-trial sampling-error correlation ${s.rho}. ` : '';
      const failed = s.draws - s.completed;
      const limits = s.points[0]?.ci;
      const calibration = limits && (limits[0] > 0.05 || limits[1] < 0.05) ? ' The null rejection interval excludes the nominal 5%.' : '';
      return note(`${within}${s.completed} of ${s.draws} fits succeeded. Seed ${s.seed}.${failed ? ' Rates and intervals are conditional on successful fits.' : ''}${s.reduced ? ` Outcome variance dropped in ${s.reduced} refits.` : ''}${calibration}`)
        + (s.completed ? table(d, s.points, true, `${s.rho ?? ''}-${s.seed ?? ''}`) : '');
    }).join('');
}

/** Draws the designs' curves into `host`; `results[i]` is design i's simulation when it was made elsewhere (the Summary page's export). */
export function mountPowerChecks(host, designs, { results = null } = {}) {
  if (!host || !designs.length) return;
  host.innerHTML = disclosure({ title: 'Design power', body: note('Planning scenarios for the overall effect, two-sided α = 0.05. The null row gives the false-positive probability.')
    + designs.map((d, i) => `<section><h4>${esc(d.title)}</h4>${note(d.reason || d.description)}${d.reason ? '' : `<div data-power-result="${i}"></div>`}</section>`).join('') });
  for (const [i, d] of designs.entries()) {
    if (d.reason) continue;
    const result = host.querySelector(`[data-power-result="${i}"]`);
    if (!result) continue;
    if (d.method === 'EE') {
      result.innerHTML = table(d, d.values.map((effect, j) => ({ effect, power: meanPower({ theta: d.theta[j], vi: d.vi }).power })), false);
      wireDataTables(result);
    } else if (results) {
      result.innerHTML = results[i] ? simulationHtml(d, results[i]) : note('This curve was not simulated for this copy.');
      wireDataTables(result);
    } else if (typeof Worker === 'undefined') {
      result.textContent = 'Simulation requires a background worker.';
    } else {
      result.textContent = 'Computing the power curve…';
      import('./power-run.mjs').then(m => m.runPower(d)).then(r => { if (result.isConnected) { result.innerHTML = simulationHtml(d, r); wireDataTables(result); } })
        .catch(() => { if (result.isConnected) result.textContent = 'The power worker could not complete the simulation.'; });
    }
  }
}

export function showPooledPower(el, result) {
  mountPowerChecks(el.querySelector('[data-analysis-power]'), [pooledPowerDesign(result)]);
}
