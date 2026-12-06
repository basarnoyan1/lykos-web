// A figure of a manuscript drawn from the Lykos chart its caption names (plan W11, W4): which output a figure's place stands for, its
// definition, its rendered model (once per output and revision of the research inputs), and the chart drawn into a page box. The Manuscript
// reader draws it on screen (views/manuscript-reader.mjs); the Journal view draws it at the journal's figure size on the style's page
// (views/journal-preview.mjs), where the file's picture stood before.
import { store$get as get, store$getIndexVersion as getIndexVersion } from "../boot.mjs";
import { outputById, currentSpec } from './output-spec.mjs';
import { renderOutput, chartSvg, chartParts, linkStudies } from './output-render.mjs';
import { figureTokens } from './figure-style.mjs';
import { lib_html$sanitizeSvg as sanitizeSvg } from "../boot.mjs";

/** The output's definition: the project's own, or the one the review's tools saved beside it (.lykos/mcp-outputs.json, `src.sidecar`). */
export function specOf(src, id) {
  const own = outputById(get(), id), spec = own && currentSpec(own);
  if (spec) return spec;
  return (src?.sidecar?.outputs || []).find(o => o.id === id)?.versions?.at(-1)?.spec || null;
}

/** The Lykos chart a figure's place ("Figure 2") names, in a read manuscript `{ stale, src }`: { id, spec, title }, or null when the figure is a picture of the file only (`flow: true`, `spec: null` for the study-selection flow). Nothing is rendered here. */
export function liveSpecOf({ stale, src }, place) {
  const o = stale?.outputs?.get(place);
  // the app's own flow diagram (lib/figure-places.mjs): no saved definition, drawn from the review's counts
  if (o?.flow) return { id: o.id, flow: true, spec: null, title: o.title || '' };
  const spec = o && specOf(src, o.id);
  return spec && spec.kind === 'chart' && spec.chart ? { id: o.id, spec, title: o.title || '' } : null;
}

const models = new Map();
// A page without the research inputs (the results page, lib/results-page.mjs) gives the models rendered when it was exported: a model is then
// read from them and never computed (the state it holds would give wrong numbers, not none), and an output they lack draws nothing.
let given = null;
/** The models to read instead of rendering, by output id; null renders again. */
export function useModels(byId) { given = byId ? new Map(Object.entries(byId)) : null; models.clear(); appModels.clear(); }
/** An output's rendered model, once per output and revision of the research inputs (the store's index version), not per draw. */
export async function liveModelOf(id, spec, options) {
  if (given) { if (!given.get(id)) throw new Error(`${id} is not in this snapshot`); return given.get(id); }
  const key = `${id}:${getIndexVersion()}`;
  if (models.has(key)) return models.get(key);
  // The standalone results page already holds its figures and never needs the project loader.
  const { readyProjectOutput } = await import('./output-sources-ready.mjs');
  const ready = await readyProjectOutput(get(), spec, options);
  if (!ready) return null;
  const model = renderOutput(ready.s, ready.spec);
  if (models.size > 24) models.clear();
  models.set(key, model);
  return model;
}

const appModels = new Map();
/**
 * The model the App view draws: `liveModelOf`, and a row whose study column ("Kawabori 2021" of a dataset) names exactly one paper of the
 * project given the paper's id as its record, so a press on it opens that study as a row of an evidence table does. A label that fits two
 * papers or none leaves the row as it was. The printed figure (chartForBox) and the Journal view are drawn from `liveModelOf` and are not changed.
 */
export async function appModelOf(id, spec, papers, options) {
  const key = `${id}:${getIndexVersion()}:${papers.length}`;
  if (appModels.has(key)) return appModels.get(key);
  const m = await liveModelOf(id, spec, options);
  if (!m) return null;
  const out = linkStudies(m, papers);
  if (appModels.size > 24) appModels.clear();
  appModels.set(key, out);
  return out;
}

/**
 * The chart drawn for a printed page: `box` { width, height } in CSS px (96 to the inch) is the figure's page box. It is drawn as the house
 * export draws it (print colours, whatever the app's theme; rows and type made smaller until it fits the height), without the output's
 * own source line, since the manuscript's legend says what the figure is. With a `journal` (lib/journal-charts.mjs journalCharts of the
 * page's journal style) it is drawn as that journal draws a chart, and a chart that journal carries over pages in place of setting it
 * smaller (lib/output-render.mjs chartParts) comes in parts: `whole` is the height a page leaves a part that stands without the legend
 * (default the box's), `place` the figure's name ("Figure 2") for the words that say it goes on. Answers { svg, m } (the rendered output
 * `m` for the marks) and, when the chart takes more than one page, `parts` (the SVG of each, `svg` the last, which stands in the box
 * with the legend), or null when the output has no rows to draw.
 */
export function chartForBox(m, box, journal = null, { whole = null, place = '' } = {}) {
  if (!m?.result?.rows?.length) return null;
  const inch = 96, fitted = { ...m, spec: { ...m.spec, chart: { ...m.spec.chart, widthIn: box.width / inch, heightIn: box.height / inch, footer: false } } };
  try {
    const opts = { width: box.width, style: figureTokens(null, { medium: 'export' }), journal };
    if (!journal) return { svg: sanitizeSvg(chartSvg(fitted, opts)), m };
    const parts = chartParts(fitted, { ...opts, heightIn: Math.max(whole ?? 0, box.height) / inch, lastIn: box.height / inch, place }).map(sanitizeSvg);
    return parts.length > 1 ? { svg: parts.at(-1), parts, m } : { svg: parts[0], m };
  } catch { return null; }
}
