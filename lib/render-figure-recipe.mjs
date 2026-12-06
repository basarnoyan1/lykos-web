// Resolve saved Make a figure settings through the same source tables, study filters and figure builders as its preview.
import { researchKinds } from './research-figure-kinds.mjs';
import { compareKind } from './figure-compare.mjs';
import { projectFigureData } from './project-figure-data.mjs';
import { placeOfOutput } from './trace-links.mjs';
import { savedOutputEntries } from './output-record.mjs';
import { validAppearance } from './output-appearance.mjs';
import { sourceTable, chartSources } from './results-chart-data.mjs';
import { KINDS, drawFigureSelection, savedFieldProblem, settle } from './results-figure-kinds.mjs';
import { studyFilterController } from './results-study-filters.mjs';

const rendering = new WeakMap();
export function renderFigureRecipe(s, spec, renderLinked) {
  const path = rendering.get(s) || new Set();
  if (path.has(spec.id)) throw Error('The saved figure refers to itself through its data sources.');
  rendering.set(s, path); path.add(spec.id);
  try { return replay(s, spec, renderLinked); }
  finally { path.delete(spec.id); if (!path.size) rendering.delete(s); }
}
function replay(s, spec, renderLinked) {
  const params = new URLSearchParams(spec.query.code), kind = params.get('kind') === compareKind.id ? compareKind : [...researchKinds, ...KINDS].find(k => k.id === params.get('kind'));
  if (!kind) throw Error('The saved figure kind is unavailable.');
  if ((kind.file === 'table') !== (spec.kind === 'table')) throw Error('The saved figure kind and its output type disagree.');
  const data = params.get('data') || 'studies', join = params.get('join') || '', output = data.startsWith('out:') ? data.slice(4) : '';
  const places = spec.query.places || {}, entries = new Map(savedOutputEntries(s).map(o => [o.id, o]));
  const withScales = data === 'arms' || data === 'scales' || params.has('sf.scale');
  const snap = projectFigureData(s, { withScales, renderLinked, placeOf: id => places[id] || s.externalOutputs?.manuscript?.displayLayouts?.[id]?.place || placeOfOutput(entries.get(id))?.label || '' });
  const source = output ? (join ? 'joined' : 'output') : data;
  if ((output && !entries.has(output)) || (join && (!output || join === output || !entries.has(join))) || (!output && !chartSources(snap).some(x => x.id === data)))
    throw Error('A data source used by the saved figure is unavailable.');
  const table = sourceTable(snap, source, { a: output, b: join });
  const fields = Object.fromEntries(kind.fields.filter(f => params.has('f.' + f.key)).map(f => [f.key, params.get('f.' + f.key)]));
  const where = params.get('where') || '';
  const problem = savedFieldProblem(kind, table, params);
  if (problem) throw Error(problem);
  const choices = settle(table, kind, fields), selected = new Map();
  for (const [key, value] of params) if (key.startsWith('sf.') && key.length > 3 && value) {
    const facet = key.slice(3);
    if (!selected.has(facet)) selected.set(facet, new Set());
    selected.get(facet).add(value);
  }
  const sf = selected.size ? studyFilterController(snap, { sf: Object.fromEntries([...selected].map(([key, vs]) => [key, [...vs]])) }, {
    placesFor: () => new Map(snap.outputs.map(o => [o.id, o.place?.label])),
    byPlace: (a, b) => a.place.label.localeCompare(b.place.label, undefined, { numeric: true }),
  }).rowStudyFilter(table.rows.map(r => r.study ? [r.study] : [])) : { active: false };
  let appearance = null;
  try { const a = JSON.parse(params.get('print')); if (validAppearance(a)) appearance = a; } catch { /* Older recipes use the default style. */ }
  const { r } = drawFigureSelection(table, kind, choices, sf, { q: params.get('q') || '', where, is: params.get('is') || '', appearance });
  if (!r.m) throw Error(r.error || 'The saved figure has no rows to draw.');
  if (r.cat) r.m.semanticPalette = r.cat;
  r.m.spec = { ...r.m.spec, id: spec.id, title: spec.title, query: spec.query };
  return r.m;
}
