// The next work in a review, derived from authoritative project state. A
// navigation action never changes a scientific decision or accepts a proposal.
// A primary study (a trial, a cohort, a survey…) has its own order: question,
// registration and sample size, then its data, its analysis, the manuscript
// and the reporting checklist; background reading comes last.
import { lib_screen$isIncluded as isIncluded } from "../boot.mjs";
import { columnsOf, templates } from './templates.mjs';
import { lib_workflow$projectMode as projectMode, lib_workflow$visibleViews as visibleViews, lib_workflow$researchType as researchType } from "../boot.mjs";
import { lib_research_types$isPrimaryType as isPrimaryType, lib_research_types$typeById as typeById } from "../boot.mjs";
import { lib_progress_gate$checks as checks, lib_progress_gate$inputs as inputs, lib_progress_gate$prismaDrawn as prismaDrawn } from "../boot.mjs";   // the reporting checklist loads with a primary study (lib/progress-gate.mjs)
import { lib_outcomes$outcomes as outcomeList, lib_outcomes$analysisOf as analysisOf } from "../boot.mjs";
import { currentDatasetAnalyses } from './dataset-analysis-core.mjs';
import { lib_review_studies$reviewStudies as reviewStudies } from "../boot.mjs";
import { lib_library_records$isRegistryRecord as isRegistryRecord } from "../boot.mjs";
import { lib_record_role$reviewRecords as reviewRecords } from "../boot.mjs";
import { lib_review_studies$patientStudies as patientStudies } from "../boot.mjs";
import { schema$prismaNeeded as prismaNeeded } from "../boot.mjs";
import { lib_cells$patientCountOf as patientCountOf, lib_cells$cellsOf as cellsOf, lib_cells$hasCell as hasCell, lib_cells$addressOf as addressOf } from "../boot.mjs";

export function nextResearchActions(state, { limit = 8 } = {}) {
  const out = [];
  const add = (kind, view, text, extra = {}) => out.push({ kind, view, text, ...extra });
  const papers = state.papers || [];
  const mode = projectMode(state);
  const type = researchType(state).id;
  if (!mode) return [];
  if (isPrimaryType(type)) return primaryActions(state, type, limit);
  // a review works on its studies (lib/review-studies.mjs): a record waiting for its full text or a linked report is not one
  const review = mode === 'workspace' ? null : reviewStudies(state);
  const included = review ? review.studies : papers.filter(p => isIncluded(state, p.id));

  if (mode !== 'workspace' && !state.protocol?.title && !state.paper?.title) add('protocol', 'protocol', 'Define review question');
  if (type === 'case-series' && !state.protocol?.title) add('protocol', 'protocol', 'Define study objective');
  if (mode !== 'workspace' && !state.protocol?.criteria?.length) add('protocol', 'protocol', 'Define eligibility criteria');
  if (!state.searches?.length && !papers.length) add('search', 'search', type === 'case-report' ? 'Find background literature' : mode === 'workspace' ? 'Find papers' : 'Run first literature search');

  // records awaiting classification (a language, a report not found) are an end of screening, not records to screen (31 Oct 2026)
  const undecided = review ? review.taOpen : reviewRecords(state).filter(p => !state.screening?.[p.id] || state.screening[p.id].decision === 'uncertain');
  if (undecided.length) add('screening', 'screening', `Screen ${undecided.length} ${undecided.length === 1 ? 'record' : 'records'}`);
  if (review?.waiting.length) add('screening', 'screening', `Decide ${review.waiting.length} full ${review.waiting.length === 1 ? 'text' : 'texts'}`);
  if (review?.ftUncertain.length) add('screening', 'screening', `Resolve ${review.ftUncertain.length} uncertain full ${review.ftUncertain.length === 1 ? 'text' : 'texts'}`);

  // a registry entry included on its posted results has no report to attach (29 Nov 2026)
  const missingPdf = included.filter(p => !p.pdf && !p.pdfRel && !isRegistryRecord(p));
  for (const p of missingPdf.slice(0, 2))
    add('full_text', 'library', `Attach full text: ${p.label || p.title || p.id}`, { paperId: p.id });

  // Lykos's own Study data fields stand in for a table the project has not made; a review that holds its data per patient and has put
  // nothing in them is not asked to fill them (4 Dec 2026: a pooled case review's 109 patients behind "Fill 6 cells: Pham 2026, Study data")
  const perPatient = patientStudies(state).cells > 0;
  const unused = t => t.id === 'default' && perPatient && !cellsOf(state).some(r => !`${r.column}${r.outcome || ''}${r.arm || ''}`.includes('.'));
  const tableList = templates(state).filter(t => !unused(t)).map(t => ({ template: t, columns: columnsOf(t.id, state) }));
  const running = new Set(), completed = new Set();
  for (const r of state.runs || []) {
    const key = `${r.paper_id}:${r.template_id}`;
    if (r.status === 'running') running.add(key);
    if (r.kind === 'fill' && r.status === 'done') completed.add(key);
  }
  const pending = [];
  const fill = [];
  // a multi-arm table holds a study's values in its arms ("p:f@arm1"): such a cell is filled (as lib/extraction-summary.mjs armIndex reads them;
  // not imported here, to keep the shell's static graph small)
  const arms = new Set(cellsOf(state).filter(r => r.arm).map(r => addressOf({ ...r, arm: null })));
  for (const p of included) {
    if (!p.pdf) continue;
    for (const { template: t, columns: cols } of tableList) {
      if (!cols.length) continue;
      let proposed = 0, firstProposed = '', missing = 0, firstMissing = '';
      for (const c of cols) {
        const key = `${p.id}:${c.id}`;
        if (state.proposals?.[key]) { proposed++; firstProposed ||= c.id; }
        else if (!hasCell(state, { study: p.id, column: c.id }) && !arms.has(key)) { missing++; firstMissing ||= c.id; }
      }
      if (proposed) {
        if (pending.length < 3) pending.push({ p, t, columnId: firstProposed, count: proposed });
        continue;
      }
      if (!missing || running.has(`${p.id}:${t.id}`)) continue;
      if (fill.length < 3) {
        fill.push({ p, t, count: missing, columnId: firstMissing, attempted: completed.has(`${p.id}:${t.id}`) });
      }
    }
    if (pending.length >= 3 && fill.length >= 3) break;
  }
  const addCells = (kind, title, { p, t, columnId }) => {
    const study = p.label || p.id;
    add(kind, 'extraction', `${title}: ${study}, ${t.name}`,
      { paperId: p.id, templateId: t.id, columnId, title, detail: [study, t.name].filter(Boolean).join(', ') });
  };
  for (const row of pending)
    addCells('review', `Review ${row.count} proposed ${row.count === 1 ? 'cell' : 'cells'}`, row);
  for (const row of fill)
    addCells(row.attempted ? 'complete' : 'fill', `${row.attempted ? 'Complete' : 'Fill'} ${row.count} ${row.count === 1 ? 'cell' : 'cells'}`, row);

  const noAppraisal = included.filter(p => !Object.keys(state.assessments?.[p.id] || {}).length && !Object.keys(state.robReview?.records?.[p.id] || {}).length);
  if (noAppraisal.length) add('appraisal', 'appraisal', `Appraise ${noAppraisal.length} ${noAppraisal.length === 1 ? 'study' : 'studies'}`);

  const analysisStatus = inputs.pooledInputStatus(state);
  if (analysisStatus === 'stale') add('analysis', 'analysis', 'Rerun analysis: accepted inputs changed');
  else if (analysisStatus === 'untracked') add('analysis', 'analysis', 'Check analysis inputs');

  const blocks = state.manuscript?.blocks || [];
  if (included.length && !blocks.length && !state.externalOutputs?.manuscript?.file) add('manuscript', 'manuscript', 'Start the manuscript');
  // the counts the flow draws, derived from the record or entered (as Needs attention and readiness count them): a flow drawn whole from the
  // record needs nothing typed (4 Dec 2026: a pooled case review, its flow complete, was told to "Reconcile reporting counts")
  if (papers.length) { const flow = prismaNeeded(state, prismaDrawn(state)), blank = flow.total - flow.filled;
    if (blank > 0) add('reporting', 'reporting', `Fill ${blank} PRISMA ${blank === 1 ? 'count' : 'counts'}`); }

  // A case report's library is background reading: no full texts to chase and
  // no flow counts to reconcile. Its manuscript starts from the case.
  if (type === 'case-report') {
    const kept = out.filter(a => a.view === 'search');
    if (!blocks.length) kept.push({ kind: 'manuscript', view: 'manuscript', text: 'Start the manuscript' });
    return kept.slice(0, Math.max(0, limit));
  }
  const visible = new Set(visibleViews(state));
  return out.filter(a => visible.has(a.view)).slice(0, Math.max(0, limit));
}

const REGISTERED = new Set(['rct', 'cohort-study', 'case-control-study', 'diagnostic-study', 'prognostic-model', 'guideline']);
export const SIZED = new Set(['rct', 'cohort-study', 'case-control-study', 'diagnostic-study', 'prognostic-model', 'survey-study']);
function primaryActions(s, type, limit) {
  const out = [];
  const add = (kind, view, text, extra = {}) => out.push({ kind, view, text, ...extra });
  const t = typeById(type);
  const rows = (s.datasets || []).reduce((a, d) => a + (d.rows || []).length, 0), patients = patientCountOf(s);
  const hasData = rows > 0 || patients > 0;
  const ran = inputs.survivalInputStatus(s) === 'current' || currentDatasetAnalyses(s).length > 0 || (s.advancedAnalyses || []).some(a => inputs.advancedInputStatus(a, s) === 'current') || outcomeList(s).some(o => analysisOf(s, o.id));
  const blocks = s.manuscript?.blocks || [];
  const rep = checks.module()?.reportingOf(s);   // null until the checks are here: no reporting step is offered then
  if (!s.protocol?.title && !s.paper?.title) add('protocol', 'protocol', 'Define the study question');
  if (REGISTERED.has(type) && !s.paper?.registration) add('protocol', 'protocol', type === 'guideline' ? 'Record the guideline registration' : 'Record the registration', { go: 'protocol:registration' });
  if (SIZED.has(type) && !s.protocol?.sampleSize) add('analysis', 'analysis', 'Set the sample size');
  if (!hasData) add('data', t?.patientData ? 'patients' : 'datasets', t?.patientData ? 'Enter or import participant data' : 'Import the study data');
  else if (!ran) add('analysis', 'analysis', 'Run the analysis');
  if (!blocks.length) add('manuscript', 'manuscript', 'Start the manuscript');
  else if (rep && !rep.reported) add('reporting', 'reporting', `Report against ${rep.name}`);
  if (!s.searches?.length && !(s.papers || []).length) add('search', 'search', 'Find background literature');
  const visible = new Set(visibleViews(s));
  return out.filter(a => visible.has(a.view)).slice(0, Math.max(0, limit));
}
