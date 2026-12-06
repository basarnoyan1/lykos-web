import { lib_cells$loadProofs as loadProofs, lib_cells$proofOf as proofOf } from "../boot.mjs";
// Resolve an assistant's requested destination against the open project. A specific request
// must reach that object. An unavailable object leaves the researcher's current page in place.
const STUDY_PAGES = new Set(['library','screening','extraction','appraisal','notes']);
const nonempty = value => typeof value === 'string' && value.trim().length > 0;

export async function assistantTarget(s, a) {
  const page = a.page, record = a.record, column = a.column;
  if (a.stage != null && (page !== 'screening' || !record || !['ta','ft'].includes(a.stage))) throw new Error('A screening stage needs a study and either ta or ft.');
  if (column != null && (!nonempty(column) || !record || page !== 'extraction')) throw new Error('An extraction column needs an exact study ID on Extraction.');
  if (a.evidence != null && (!column || !Number.isSafeInteger(a.evidence) || a.evidence < 1)) throw new Error('Choose a saved extraction cell and a one-based evidence number.');   // lint-cells: not a value entry (the tool's arguments)
  if (a.from != null && (a.evidence == null || !['accepted','proposed'].includes(a.from))) throw new Error('Choose accepted or proposed evidence for the cell.');   // lint-cells: not a value entry (the tool's arguments)
  if (a.dataset != null && (page !== 'datasets' || a.result || record)) throw new Error('Open a dataset on Datasets.');
  if (record != null && (!nonempty(record) || !STUDY_PAGES.has(page) || a.result)) throw new Error('That page cannot open a study by ID.');
  const paper = record && s.papers?.find(p => p.id === record);
  if (record && !paper) throw new Error('This study ID is absent from the current project.');
  if (a.stage==='ft' && s.screening?.[record]?.decision!=='include') throw new Error('This study has not advanced to the full-text screening list.');
  if (column) {
    const { columnsOf, templates } = await import('./templates.mjs');
    if (!templates(s).some(t => columnsOf(t.id,s).some(c => c.id===column))) throw new Error('This extraction column is unavailable.');
    if (a.evidence != null) {   // lint-cells: not a value entry (the tool's arguments)
      // the accepted cell's evidence is its proof (lib/cells.mjs, the study's proofs loaded); a proposal holds its own
      let list;
      if (a.from === 'proposed') list = s.proposals?.[record + ':' + column]?.evidence;   // lint-cells: not a value entry (a proposal)
      else { await loadProofs(s, record); list = proofOf(s, { study: record, column })?.evidence; }
      const e = list?.[a.evidence-1];   // lint-cells: not a value entry (the tool's arguments)
      if (!e) throw new Error('This evidence entry is unavailable. Read the current extraction cell.');
      if (e.kind === 'abstract' || e.locator?.kind === 'abstract') return { page:'library', record, source:'abstract' };
      if (e.kind === 'website') return { page:'extraction', record, column, document:e.doc_id || record, locator:e };
      const loc = e.locator || e;
      const doc = String(loc.doc_id || e.doc_id || record), pageNumber = Number(loc.page ?? e.page);
      if (!Number.isSafeInteger(pageNumber) || pageNumber<1 || !s.papers?.some(p => p.id===doc && p.pdf)) throw new Error('The saved evidence has no available PDF page. Open the extraction cell to inspect its provenance.');
      return { page:'extraction', record, column, document:doc, locator:{ ...loc, page:pageNumber, quote:loc.quote || e.quote || '' } };
    }
  }
  if (a.result != null) {
    if (!nonempty(a.result) || !['analysis','datasets'].includes(page)) throw new Error('A saved result needs its exact registry ID on Analysis or Datasets.');
    const { analysisRegistry } = await import('./research-copilot.mjs');
    const r = analysisRegistry(s).find(r => r.id===a.result);
    if (!r) throw new Error('This saved result is unavailable. Read analysis_result to list current IDs.');
    if (r.family === 'pooled' && page==='analysis') return { page, result:r.id, slot:r.id.slice('pooled:'.length) };
    if (['dataset','prediction'].includes(r.family) && page==='datasets') return { page, result:r.id, keptResult:r.id.slice('dataset:'.length) };
    if (r.family==='survival' && page==='analysis') return { page, result:r.id, analysisMode:'survival' };
    throw new Error('This result has no exact destination on that page. Read it with analysis_result.');
  }
  if (a.dataset != null) {
    const { findDataset } = await import('./datasets.mjs');
    const d = findDataset(a.dataset,s);
    if (!d) throw new Error('This dataset is unavailable or its name is ambiguous.');
    return { page, dataset:d.id };
  }
  return { page, ...(record ? { record } : {}), ...(column ? { column } : {}), ...(a.stage ? { stage:a.stage } : {}) };
}
