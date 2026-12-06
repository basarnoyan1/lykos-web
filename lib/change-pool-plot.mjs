// The SMCR pools' small plots on one shared axis (Syntheses › Change, Explore, the Summary page).
import { sharedAxis } from './change-tables.mjs';

export const PLOT_W = 176, ROW = 19.5;
/** One axis shared by every SMCR pool in the list, so the rows compare: the null, every row's estimate and the 95% CIs, widened to whole
 *  halves. Prediction intervals do not set it: with few trials one can be many times wider than every CI and would leave each CI a dot
 *  (owner, 8 Nov 2026). Nor does a CI more than WIDE times the median CI's width: one scale pooled from three trials set −5 to 10 for
 *  estimates between 0 and 1 (ergonomics review, 28 Nov 2026). An interval that runs past the axis is drawn to its edge and ends in an
 *  arrow (poolPlot); its estimate is always on the axis. */
export function axisRange(items) { return sharedAxis(items.map(x => x.plot)); }
export const plotX = ([lo, hi], v, w = PLOT_W) => 2 + (w - 4) * (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo);
/** One pool on the shared axis: its prediction interval as a hairline (an arrow at an end that runs past the axis), its 95% CI as a line,
 *  the estimate as a diamond, the null as the axis's line. */
export function poolPlot(p, range, w = PLOT_W) {
  if (!p) return '';
  const y = ROW / 2, x = v => plotX(range, v, w), [lo, hi] = range;
  // one arrow at an end: the CI's when the CI itself runs past, else the prediction interval's
  const end = (ci, pi, at, d) => (ci ? `<path class="syn-mini-ci-arrow" d="M${x(at)} ${y}${d}"/>` : pi ? `<path class="syn-mini-pi-arrow" d="M${x(at)} ${y}${d}"/>` : '');
  const past = end(p.lo < lo, p.pi_lo != null && p.pi_lo < lo, lo, 'l4 -3v6z') + end(p.hi > hi, p.pi_hi != null && p.pi_hi > hi, hi, 'l-4 -3v6z');
  return `<svg class="syn-mini" width="${w}" height="${ROW}" viewBox="0 0 ${w} ${ROW}" aria-hidden="true"><line class="syn-mini-null" x1="${x(0)}" y1="0" x2="${x(0)}" y2="${ROW}"/>
    ${p.pi_lo != null ? `<line class="syn-mini-pi" x1="${x(p.pi_lo)}" y1="${y}" x2="${x(p.pi_hi)}" y2="${y}"/>` : ''}${past}<line class="syn-mini-ci" x1="${x(p.lo)}" y1="${y}" x2="${x(p.hi)}" y2="${y}"/>
    <path class="syn-mini-pt" d="M${x(p.est)} ${y - 5}l5 5l-5 5l-5 -5z"/></svg>`;
}
