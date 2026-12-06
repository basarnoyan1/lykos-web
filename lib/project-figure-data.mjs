// What Make a figure draws from (plan §4.15j, "Make a figure"), made from the project's state: the included studies with their values and
// risk of bias, the saved tables and figures, and the Scales. The summary page's snapshot holds the same parts (lib/results-page.mjs
// resultsSnapshot, which takes each study's from figureStudy and each output's title from outputTitle); the app's own Make a figure
// (views/make-figure.mjs) takes figureData, whose outputs render a model only when one is chosen, as a saved table can take minutes.
import { recordSources } from './study-facets.mjs';
import { lib_screen$isIncluded as isIncluded } from "../boot.mjs";
import { studyValues, studyRob } from './study-evidence-rows.mjs';
import { currentSpec, savedOutputEntries } from './output-record.mjs';
import { analysisTableGroup } from './dataset-caption.mjs';
import { summaryScales } from './results-scales.mjs';
import { analysisSources, PATIENT_SOURCE } from './dataset-analysis-core.mjs';

export const outputStudyRefs = m => new Set([...(m?.groups || []).flatMap(g => g.refs || []), ...(m?.result?.refs || [])].flat(3).map(r => (typeof r === 'string' ? r : r?.paperId || r?.id)).filter(Boolean));

/** A study's values (each with its column, outcome entry and arm, "out_end_mean~e2@arm1") and its risk of bias, as the page and the figures read them. */
export function figureStudy(s, p) {
  return {
    values: studyValues(s, p).map(g => ({ group: g.group, rows: g.rows.map(r => ({ label: r.label, text: r.text, field: r.field })) })),
    rob: studyRob(s, p),
  };
}

/** An output's title without the paper's label in front ("Table 2. Baseline" is "Baseline"): the place says it. */
export const outputTitle = (spec, id) => (spec?.title || id).replace(/^(?:Supplementary\s+|Appendix\s+)?e?(?:Table|Figure)\s+S?\d+[a-z]?\.\s*/i, '');

/**
 * Make a figure's data from state `s`: { studies, outputs, scales }. Each output is { id, title, kind, ready, model }, `model` drawn on its
 * first read and kept (null when it cannot be drawn). `placeOf(id)` names an output's place in the paper ("Table 2"), or ''.
 */
export function projectFigureData(s, { placeOf = () => '', withScales = true, renderLinked }) {
  const papers = s.papers || [], included = papers.filter(p => isIncluded(s, p.id)), incIds = new Set(included.map(p => p.id));
  const sources = new Map();
  for (const p of included) {
    const id = incIds.has(p.reportOf) ? p.reportOf : p.id;
    if (!sources.has(id)) sources.set(id, new Set());
    for (const source of recordSources(p)) sources.get(id).add(source);
  }
  const studies = included.filter(p => !(p.reportOf && incIds.has(p.reportOf)))
    .map(p => ({ id: p.id, label: p.label || p.title || p.id, year: p.year ?? null, sources: [...sources.get(p.id)], ...figureStudy(s, p) }));
  const outputs = savedOutputEntries(s).filter(o => currentSpec(o)).map(o => {
    const spec = currentSpec(o), at = placeOf(o.id), analysisGroup = analysisTableGroup(spec);
    let model;
    return {
      id: o.id, title: outputTitle(spec, o.id), kind: spec.kind === 'chart' ? 'figure' : 'table', ready: true,
      ...(at ? { place: { label: at } } : {}), ...(analysisGroup ? { analysisGroup } : {}),
      get model() {
        if (model === undefined) try { model = renderLinked(s, spec, included); } catch { model = null; }
        return model;
      },
    };
  });
  // a report's arms stand under its trial; the Scales' outputs column is left out (it would draw every output)
  const studyIdOf = new Map(included.map(p => [p.id, p.reportOf && incIds.has(p.reportOf) ? p.reportOf : p.id]));
  let scales = null;
  if (withScales) try { scales = summaryScales(s, { studyOf: id => studyIdOf.get(id) || null, outputs: [] }); } catch { /* no Scales */ }
  // the researcher's own datasets and the patient table (the Datasets page's sources), a row a patient where it is the patient table
  const datasets = analysisSources(s).map(d => ({ id: d.id, name: d.name, unit: d.id === PATIENT_SOURCE ? 'patient' : d.unit || 'row', rowKey:d.rowKey, rowIds:d.rowIds, columns: d.columns, rows: d.rows }));
  // what each dataset is a query over, its source (the run it names) and whether it is archived, for the Data list's groups (lib/dataset-caption.mjs groupDatasets)
  const kept = new Map((s.datasets || []).map(d => [d.id, d]));
  for (const d of datasets) { const o = kept.get(d.id); d.basis = d.id === PATIENT_SOURCE ? 'record' : o?.basis; if (o?.source?.file) d.source = { file: o.source.file }; if (o?.archived) d.archived = o.archived; }
  const byPlace = new Map(), membership = new Map();
  for (const output of outputs) if (output.place?.label) {
    const label = output.place.label;
    if (!byPlace.has(label)) byPlace.set(label, []);
    byPlace.get(label).push(output);
  }
  const usedIn = {
    places: [...byPlace.keys()],
    studies(label) {
      if (!membership.has(label)) {
        const ids = new Set();
        for (const o of byPlace.get(label) || []) for (const id of outputStudyRefs(o.model)) if (studyIdOf.has(id)) ids.add(studyIdOf.get(id));
        membership.set(label, ids);
      }
      return membership.get(label);
    },
  };
  return { studies, outputs, scales, datasets, usedIn, state: { outputs: s.outputs || [] } };
}
