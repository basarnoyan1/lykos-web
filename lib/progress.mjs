// Where the review stands, and what is still unresolved (plan §2, "Progress").
//
// The plan is explicit that progress means unresolved work, not completion
// percentages: unreadable PDFs, missing full texts, unverified cells, stale
// figures, unsupported claims. Everything here is derived from state on demand,
// never stored, so it cannot drift from the project it describes.
import { lib_record_role$reviewRecords as reviewRecords } from "../boot.mjs";
import { lib_library_records$isRegistryRecord as isRegistryRecord, lib_library_records$pdfRank as pdfRank } from "../boot.mjs";
import { lib_fields$fields as fields } from "../boot.mjs";
import { lib_review_counts$reviewCounts as reviewCounts, lib_review_counts$appraised as appraisedStudy } from "../boot.mjs";
import { recordLevel } from './integrity-level.mjs';
import { store$get as get, store$abstractsLoading as abstractsLoading, store$inUpdate as inUpdate } from "../boot.mjs";
import { schema$PRISMA_FIELDS as PRISMA_FIELDS, schema$APPRAISAL_TOOLS as APPRAISAL_TOOLS, schema$appraisalTool as appraisalTool, schema$prismaNeeded as prismaNeeded } from "../boot.mjs";
import { lib_ipd$survivalRowsFrom as survivalRowsFrom, lib_ipd$DEFAULT_COLUMNS as DEFAULT_COLUMNS } from "../boot.mjs";
import { lib_patient_cases$caseRowsOf as caseRowsOf, lib_patient_cases$hasCases as hasCases, lib_patient_cases$casesOf as casesOf, lib_patient_cases$picksOf as picksOf, lib_patient_cases$blank as emptyCell } from "../boot.mjs";
import { savedAnalyses, currentDatasetAnalyses, isStale } from './dataset-analysis-core.mjs';
import { lib_workflow$projectMode as projectMode, lib_workflow$modeSections as modeSections, lib_workflow$visibleViews as visibleViews, lib_workflow$patientDataEnabled as patientDataEnabled, lib_workflow$projectName as projectName, lib_workflow$researchType as researchType } from "../boot.mjs";
import { lib_research_types$isPrimaryType as isPrimaryType, lib_research_types$typeById as typeById } from "../boot.mjs";
import { lib_progress_gate$checks as checks, lib_progress_gate$checksKey as checksKey, lib_progress_gate$inputs as inputs, lib_progress_gate$prismaDrawn as prismaDrawn } from "../boot.mjs";   // the manuscript findings and the reporting checklist load with a project that has them (lib/progress-gate.mjs)
import { lib_outcomes$outcomes as outcomeList, lib_outcomes$analysisOf as analysisOf, lib_outcomes$pooledResults as pooledResults, lib_outcomes$pooledCounts as pooledCounts, lib_outcomes$pooledWords as pooledWords, lib_outcomes$TABLE_SYNTHESES as TABLE_SYNTHESES } from "../boot.mjs";
import { brokenRecords } from './library-broken.mjs';
import { lib_governance_state$ethicsAttention as ethicsAttention } from "../boot.mjs";
import { lib_figure_watch$figureAttention as figureAttention } from "../boot.mjs";
import { lib_submissions$attentionItems as submissionAttention, lib_submissions$syncTasks as submissionTasks, lib_submissions$stageOf as submissionStage } from "../boot.mjs";
import { lib_picker_fields$dateValue as dateValue } from "../boot.mjs";
import { lib_manuscript$hashText as hashText } from "../boot.mjs";
import { lib_dates$ago as ago, lib_dates$plural as plural } from "../boot.mjs";
import { lib_overview_model$groupRecent as groupRecent } from "../boot.mjs";
import { lib_review_studies$reviewStudies as reviewStudies, lib_review_studies$personChecks as ledgerChecks, lib_review_studies$perVersion as keptBySections, lib_review_studies$isIncluded as isIncluded, lib_review_studies$finalDecision as finalDecision, lib_review_studies$screeningStarted as screeningStarted, lib_review_studies$patientStudies as patientStudies } from "../boot.mjs";
import { updatesItself } from './auto-rerun-state.mjs';
import { lib_cells$cellAt as cellAt, lib_cells$cellsOf as cellsOf, lib_cells$cellVerifiedAt as cellVerifiedAt, lib_cells$cellsByStudy as cellsByStudy, lib_cells$hasCell as hasCell, lib_cells$settledAtSource as settledAt, lib_cells$proofTotals as proofTotals, lib_cells$columnsOf as columnsOf, lib_cells$patientReports as patientReports } from "../boot.mjs";
import { lib_history_log$logTail as logTail } from "../boot.mjs";
// a person's checks by verification list (lib/person-checks.mjs) once that module has loaded with the stages (lib/review-state.mjs hands it
// in): it stays out of the shell's first graph, and until then Needs attention counts the review ledger's person entries as before
let personChecks = ledgerChecks;
export const usePersonChecks = fn => { personChecks = fn || ledgerChecks; };

/** A record's evidence and decision fingerprints, as an evidence baseline keeps them (lib/research-copilot.mjs evidenceBaseline). */
export const recordFingerprint = (s, p) => ({ id: p.id, key: p.key || p.id,
  evidence: hashText(JSON.stringify([p.title, p.abstract, p.pdfHash, p.documentVersion, p.doi, p.year])),
  decision: hashText(JSON.stringify([s.screening?.[p.id], s.fulltext?.[p.id]])) });
/** The records new, changed or removed between a baseline's fingerprints and the current ones: [{ kind, paperId }]. */
export function recordChanges(before = [], now = []) {
  const prior = new Map(before.map(p => [p.id, p])), live = new Set(now.map(p => p.id)), out = [];
  for (const p of now) { const old = prior.get(p.id); if (!old) out.push({ kind: 'new-record', paperId: p.id }); else if (old.evidence !== p.evidence || old.decision !== p.decision) out.push({ kind: 'changed-record', paperId: p.id }); }
  for (const p of before) if (!live.has(p.id)) out.push({ kind: 'removed-record', paperId: p.id });
  return out;
}

// a review's studies (lib/review-studies.mjs), not its records: a report linked to a study and a record waiting for its full text are not one
// (1 Nov 2026: the funnel and the stages said 133 included, 110 of 133 extracted, for the sham review's 110 studies)
const included = s => (projectMode(s) === 'workspace' ? (s.papers || []) : screeningStarted(s) ? reviewStudies(s).studies : []);
/** The studies the funnel counts as included (every record, in a workspace). */
export const includedStudies = s => included(s);
const appraised = appraisedStudy;   // one rule for every page (lib/review-counts.mjs)
/** The studies holding a value in any extraction table (a built-in field, a table's column, an arm's own value). */
// kept by the sections it reads: every value's key is read (the Overview's stages ask on each draw)
const S_EXTRACTED = ['analysis', 'customFields', 'ipdColumns', 'multiArm', 'outcomes', 'participants', 'project', 'protocol', 'settings', 'templates', 'values'];   // the sections it reads (memo-sections.test.mjs)
const extractedKept = keptBySections(extractedOnce, null, { name: 'extractedIds', sections: S_EXTRACTED });
export const extractedIds = s => new Set(extractedKept(s));
function extractedOnce(s) {
  const cols = new Set([...fields(s), ...(s.templates || []).flatMap(t => t.columns || [])].map(c => c.id)), out = new Set();
  // a study id holding ':' (a DOI) is read whole (batch e: it was cut at its first ':' and never counted); an outcome cell's column is
  // matched with its outcome, as the key's text after the study was
  for (const [study, refs] of cellsByStudy(s))
    if (refs.some(r => hasCell(s, r) && cols.has(r.outcome ? `${r.column}~${r.outcome}` : r.column))) out.add(study);
  // a study whose patients hold filled cells is extracted (a review pooled per patient: lib/review-studies.mjs patientStudies)
  for (const [id, r] of patientStudies(s).byStudy) if (r.cells) out.add(id);
  return out;
}


/**
 * One entry per stage, in the order the work happens. `state` is one of
 * 'todo' | 'active' | 'done'; `line` is the one fact worth showing.
 */
/** A primary study's analyses (kept dataset analyses, pooled outcomes, survival, advanced R kinds): `{ current, stored }`, as the Analysis stage and the readiness score count them. */
export function ownAnalyses(s) {
  const current = outcomeList(s).filter(o => analysisOf(s, o.id) && inputs.pooledInputStatus(s, analysisOf(s, o.id), o.id) === 'current').length + currentDatasetAnalyses(s).length + (inputs.survivalInputStatus(s) === 'current' ? 1 : 0) + (s.advancedAnalyses || []).filter(a => inputs.advancedInputStatus(a, s) === 'current').length;
  const stored = savedAnalyses(s).length + (s.survival ? 1 : 0) + outcomeList(s).filter(o => analysisOf(s, o.id)).length + (s.advancedAnalyses || []).length;
  return { current, stored };
}
export function stages(s = get()) {
  const papers = reviewRecords(s);
  const inc = included(s);
  const done = extractedIds(s);
  const screened = papers.filter(p => s.screening?.[p.id]).length;
  const runs = s.searches || [];
  const patients = patientReports(s);
  const usable = patients.length ? survivalRowsFrom(caseRowsOf(s, patients), columnsOf(s, 'patients', { fallback: DEFAULT_COLUMNS })).rows.length : 0;
  const ms = s.manuscript?.blocks || [];
  const words = ms.reduce((a, b) => a + b.text.split(/\s+/).filter(Boolean).length, 0);
  const drawn = prismaDrawn(s), prismaFilled = PRISMA_FIELDS.filter(f => drawn[f.id] != null && drawn[f.id] !== '').length, prismaFlow = prismaNeeded(s, drawn);
  const hasProtocol = Boolean(s.protocol?.title || s.paper?.title);
  const criteria = s.protocol?.criteria?.length || 0;

  const st = (state, line) => ({ state, line });
  // A primary study's stages are its own: question, data, analysis, writing, reporting.
  if (isPrimaryType(researchType(s).id)) {
    const t = typeById(researchType(s).id);
    const sets = s.datasets || [], rows = sets.reduce((a, d) => a + (d.rows || []).length, 0);
    const { current: res, stored } = ownAnalyses(s);
    const ran = res > 0, changed = stored > res;
    const rep = checks.module()?.reportingOf(s);   // null until the checks are here: the stage then reads as not started
    const bits = [s.paper?.registration ? 'registered' : '', s.protocol?.sampleSize ? 'sample size set' : ''].filter(Boolean);
    return [
      { key: 'protocol', name: 'Protocol', ...(hasProtocol ? st(bits.length === 2 ? 'done' : 'active', bits.join(', ') || 'Question set') : st('todo', 'Not started')) },
      ...(t?.patientData ? [{ key: 'patients', name: 'Patient data', ...(patients.length ? st('done', `${patients.length} ${patients.length === 1 ? 'participant' : 'participants'}`) : st('todo', 'No participants')) }] : []),
      { key: 'datasets', name: 'Datasets', ...(sets.length ? st('done', `${sets.length} ${sets.length === 1 ? 'dataset' : 'datasets'}, ${rows.toLocaleString()} rows`) : st('todo', 'No datasets')) },
      { key: 'analysis', name: 'Analysis', ...(changed ? st('active', `${res} current, ${stored - res} need checking`) : ran ? st('done', `${res} ${res === 1 ? 'result' : 'results'}`) : st(rows || patients.length ? 'active' : 'todo', rows || patients.length ? 'Ready to run' : 'Not run')) },
      { key: 'manuscript', name: 'Manuscript', ...(words ? st('active', `${words} ${words === 1 ? 'word' : 'words'}`) : st('todo', ms.length ? 'Empty' : 'Not started')) },
      { key: 'reporting', name: 'Reporting', ...(!rep ? st('todo', 'Not started') : rep.reported ? st(rep.reported === rep.total ? 'done' : 'active', `${rep.reported} of ${rep.total} ${rep.name} items`) : st('todo', `${rep.name} not started`)) },
      ...(visibleViews(s).includes('submissions') ? [{ key: 'submissions', name: 'Submission', ...submissionStage(s.submissions, dateValue(new Date())) }] : []),
    ];
  }
  const entries = [
    { key: 'protocol', name: 'Protocol',
      ...(hasProtocol && criteria ? st('done', `${criteria} criteria`)
        : hasProtocol || criteria ? st('active', criteria ? `${criteria} criteria` : 'No criteria')
        : st('todo', 'Not started')) },
    { key: 'search', name: 'Search',
      ...(runs.length ? st(runs.some(r => r.status === 'partial') ? 'active' : 'done',
          `${runs.length} ${runs.length === 1 ? 'run' : 'runs'}, ${papers.length} records`)
        : st('todo', 'No searches')) },
    { key: 'screening', name: 'Screening',
      ...(!papers.length ? st('todo', 'No records')
        : !reviewCounts(s).toDecide ? st('done', `${plural(inc.length, 'study', 'studies')} included`)
        : st(screened ? 'active' : 'todo', `${reviewCounts(s).toDecide.toLocaleString('en')} to decide`)) },
    { key: 'extraction', name: 'Extraction',
      ...(!inc.length ? st('todo', 'No included studies')
        : (() => { const n = inc.filter(p => done.has(p.id)).length;
            return st(n === inc.length ? 'done' : n ? 'active' : 'todo', `${n} of ${inc.length}`); })()) },
    { key: 'patients', name: 'Patient data',
      ...(!patients.length ? st('todo', 'No patients')
        : st(usable === patients.length ? 'done' : 'active',
            `${patients.length} patients${usable < patients.length ? `, ${patients.length - usable} not analysable` : ''}`)) },
    { key: 'appraisal', name: 'Appraisal',
      ...(!inc.length ? st('todo', 'No included studies')
        : (() => { const n = inc.filter(p => appraised(s, p)).length;
            return st(n === inc.length ? 'done' : n ? 'active' : 'todo', `${n} of ${inc.length}`); })()) },
    // the results stored per outcome count as run (F23, 9 Nov 2026: ASD's eight pooled proportions read "Not run"), and a set the paper
    // does not use says it is kept, not reported (lib/outcomes.mjs pooledResults)
    { key: 'analysis', name: 'Analysis',
      ...(() => { const per = pooledResults(s).filter(x => x.id !== 'primary'), words = pooledWords(pooledCounts(s));
        // a review pooled from a table keeps a dataset analysis
        const tables = savedAnalyses(s).filter(a => TABLE_SYNTHESES.includes(a?.kind));
        const stale = per.some(x => inputs.pooledInputStatus(s, x.analysis, x.id) === 'stale') || tables.some(a => isStale(a, s));
        return (s.analysis && inputs.pooledInputStatus(s) !== 'current') || (s.survival && inputs.survivalInputStatus(s) !== 'current') || stale
          ? st('active', 'Inputs changed')
          : s.survival || s.analysis
          ? st('done', `Run ${ago(s.survival?.at || s.analysis?.at)}${words && per.length > 1 ? `; ${words}` : ''}`)
          : per.length ? st('done', words)
          : tables.length ? st('done', plural(tables.length, 'meta-analysis of a table', 'meta-analyses of a table'))
          : st(usable >= 2 ? 'active' : 'todo', usable >= 2 ? 'Ready to run' : 'Not run'); })() },
    { key: 'certainty', name: 'Certainty',
      ...((s.grade || []).length ? st('done', `${s.grade.length} ${s.grade.length === 1 ? 'outcome' : 'outcomes'}`)
        : st('todo', 'No outcomes')) },
    // A qualitative synthesis: its codes and themes, then CERQual per finding.
    { key: 'synthesis', name: 'Synthesis',
      ...((s.qes?.analytical || []).length ? st('done', `${s.qes.analytical.length} analytical ${s.qes.analytical.length === 1 ? 'theme' : 'themes'}`)
        : (s.qes?.codes || []).length ? st('active', `${s.qes.codes.length} ${s.qes.codes.length === 1 ? 'code' : 'codes'}`)
        : st('todo', 'No codes')) },
    { key: 'confidence', name: 'Confidence',
      ...(() => { const all = s.qes?.analytical || [], n = all.filter(t => t.cerqual?.confidence).length;
        return !all.length ? st('todo', 'No findings') : st(n === all.length ? 'done' : n ? 'active' : 'todo', `${n} of ${all.length}`); })() },
    { key: 'manuscript', name: 'Manuscript',
      ...(words ? st('active', `${words} ${words === 1 ? 'word' : 'words'}`) : st('todo', ms.length ? 'Empty' : 'Not started')) },
    { key: 'reporting', name: 'Reporting',
      ...(prismaFilled ? st(prismaFlow.filled >= prismaFlow.total ? 'done' : 'active', `${prismaFilled} PRISMA counts`)
        : st('todo', 'No counts')) },
    // the journals the manuscript went to (lib/submissions.mjs): not submitted, where it stands, accepted or published
    { key: 'submissions', name: 'Submission', ...submissionStage(s.submissions, dateValue(new Date())) },
  ];
  if (projectMode(s) === 'workspace') entries.splice(2, 0, {
    key: 'library', name: 'Library',
    ...(papers.length ? st('active', `${papers.length} ${papers.length === 1 ? 'record' : 'records'}`)
      : st('todo', 'No records')),
  });
  const visible = new Set(visibleViews(s));
  return entries.filter(x => visible.has(x.key));
}

/**
 * The review as a funnel, for the overview: one entry per stage evidence
 * passes through, with its count, the pool it is drawn from, and the one fact
 * worth reading beside it. `pool` is how many could be at this stage (null
 * where the count is not a share of anything); the overview draws the pool
 * against everything identified, so the narrowing and the progress read at once.
 */
function funnelOf(s = get()) {
  const papers = reviewRecords(s);
  const total = papers.length;
  const inc = included(s);
  // each stage's records, decided and to decide (lib/review-counts.mjs): decided + to decide = the stage's records
  const c = reviewCounts(s), ta = c.ta.decided, taPool = c.ta.records, ft = c.ft.decided, ftPool = c.ft.records;
  const runs = (s.searches || []).length;
  const done = extractedIds(s);
  const ex = inc.filter(p => done.has(p.id)).length;
  const ap = inc.filter(p => appraised(s, p)).length;
  const noPdf = inc.filter(p => !p.pdf).length;
  const ran = s.analysis?.at || s.survival?.at;
  return [
    { key: 'search', name: 'Identified', n: total, pool: null,
      line: runs ? plural(runs, 'search', 'searches') : total ? 'Imported' : 'No searches' },
    { key: 'screening', name: 'Screened', n: ta, pool: taPool,
      line: c.ta.toDecide ? `${c.ta.toDecide.toLocaleString('en')} to decide` : total ? 'All screened' : '' },
    { key: 'screening', name: 'Full text', n: ft, pool: ftPool,
      line: c.ft.toDecide ? `${c.ft.toDecide.toLocaleString('en')} to decide` : ftPool ? 'All assessed' : '' },
    { key: 'screening', name: 'Included', n: inc.length, pool: null,
      line: [c.reports ? plural(c.reports, 'further report', 'further reports') : '', noPdf ? `${noPdf} without PDF` : ''].filter(Boolean).join(', ') },
    { key: 'extraction', name: 'Extracted', n: ex, pool: inc.length,
      line: inc.length - ex ? `${inc.length - ex} to extract` : inc.length ? 'All extracted' : '' },
    { key: 'appraisal', name: 'Appraised', n: ap, pool: inc.length,
      line: inc.length - ap ? `${inc.length - ap} to appraise` : inc.length ? 'All appraised' : '' },
    { key: 'analysis', name: 'Synthesised', n: null, pool: null,
      line: ran ? `Run ${ago(ran)}` : 'Not run' },
  ];
}

/** Something a model wrote that no person has yet checked against its source. */
export const unchecked = x => Boolean(x) && String(x.extractor || '').startsWith('model:') && x.verification !== 'verified';
/**
 * A model's cell the review's checks settled against its paper with a recorded decision (`lykos verify settle`: a quote found in the full
 * text, a derivation checked by arithmetic, a convention), for the value as it is now: a check at source, so the cell no longer counts as
 * unverified. A cell changed since its check, or challenged, counts again. This is lib/value-accuracy.mjs valueState's "settled" for a
 * recorded decision, kept here so the shell's static graph does not take that module (app/test/unverified-settled.test.mjs compares the two);
 * an agreement with no decision is left to the checks. Sham, 29 Nov 2026: 526 such cells read as "603 unverified".
 */
const addressRef = (s, key) => { try { return cellAt(s, String(key), { create: true }); } catch { return null; } };
export const settledAtSource = (s, key, x) => { const r = addressRef(s, key); return !!r && settledAt(s, r, x); };
/** A model's cell that neither a person nor the review's checks have verified against its source. */
export const uncheckedValue = (s, key, x) => unchecked(x) && !settledAtSource(s, key, x);
/** The same, counted across everything a model can write: values, notes, patient rows. */
function unverifiedOf(s = get()) {
  const values = proofTotals(s).values.unverified;
  const notes = (s.notes || []).filter(unchecked).length;
  const patients = patientReports(s).filter(unchecked).length;
  const footnotes = (s.grade || []).reduce((n, o) => n + Object.values(o.explanations || {}).filter(unchecked).length, 0);
  return { values, notes, patients, footnotes, total: values + notes + patients + footnotes };
}
/** Marks one thing a model wrote as checked by a person, with when. */
export const checkedStamp = () => ({ verification: 'verified', verified_at: new Date().toISOString() });

/**
 * What still needs a person. Each item names a count and where to go.
 * Severity: 'block' stops a claim being made; 'gap' is work not yet done.
 */
function unresolvedOf(s = get()) {
  const out = [];
  // kind: what lib/arrive.mjs says on arrival; ids: the records the destination can narrow its list to
  // no `n` key without a count, so lib/warm-start.mjs can keep the list
  const add = (kind, severity, view, text, n, extra = {}) => { if (n === undefined || n > 0) out.push({ kind, severity, view, text, ...(n === undefined ? {} : { n }), ...extra }); };
  const idsOf = list => ({ ids: list.map(p => p.id) });
  const papers = reviewRecords(s);
  // a review's studies, not its records (lib/review-studies.mjs): a record waiting for its full text or a linked report is not one
  const review = projectMode(s) === 'workspace' ? null : reviewStudies(s);
  const inc = review ? review.studies : included(s);
  const done = extractedIds(s);

  const primary = isPrimaryType(researchType(s).id);
  // Screening, extraction, appraisal and PRISMA are a review's work: a case report or a primary study is not asked for them (COHERENCE-REVIEW A18)
  const reviewWork = !primary && researchType(s).id !== 'case-report';
  if (!projectName(s)) add('no-title', 'gap', 'protocol', primary ? 'Study has no title' : 'Review has no title');
  if (!primary && !(s.protocol?.criteria?.length)) add('no-criteria', 'gap', 'protocol', 'No eligibility criteria');
  // A retraction or expression of concern on a record still in the review (lib/integrity.mjs); a correction alone, or a record
  // excluded at screening, is shown on the Library's Retractions and corrections page but asks nothing here.
  const noticedList = papers.filter(p => ['retraction', 'concern'].includes(recordLevel(p)) && finalDecision(s, p.id)?.decision !== 'exclude'), noticed = noticedList.length;
  const noticedIncluded = noticedList.filter(p => isIncluded(s, p.id)).length === noticed && noticed > 0;
  const noticeWord = noticedList.some(p => recordLevel(p) === 'concern') ? 'a retraction or concern notice' : 'a retraction notice';
  add('retraction', 'block', 'library', `${noticed} ${noticedIncluded ? (noticed === 1 ? 'included study has' : 'included studies have') : noticed === 1 ? 'record has' : 'records have'} ${noticeWord}`, noticed, idsOf(noticedList));
  // Malformed identifiers and missing titles (lib/library-quality.mjs) break lookups and citations; the Overview points at the check, saying
  // which of the two and whether any of them is still in the review (31 Oct 2026: "14 records have a malformed identifier or missing title"
  // were 14 records without a title, all excluded at title and abstract)
  const brokenIds = new Set(brokenRecords(papers)), brokenList = papers.filter(p => brokenIds.has(p.id)), broken = brokenList.length;
  const untitled = brokenList.filter(p => !/[\p{L}\p{N}]/u.test(String(p.title ?? '').replace(/<[^>]*>/g, '')) || /^untitled$/i.test(String(p.title ?? '').trim())).length;
  const what = untitled === broken ? (broken === 1 ? 'has no title' : 'have no title') : !untitled ? `${broken === 1 ? 'has' : 'have'} a malformed identifier` : `have no title or a malformed identifier`;
  const allOut = broken > 0 && brokenList.every(p => finalDecision(s, p.id)?.decision === 'exclude');
  add('malformed', 'gap', 'library', `${broken} ${allOut ? 'excluded ' : ''}${broken === 1 ? 'record' : 'records'} ${what}`, broken, idsOf(brokenList));
  // Records new, changed or removed since the last evidence baseline kept (the Library's Evidence changes page); none kept, nothing asked.
  const baseline = (s.evidenceBaselines || []).at(-1);
  // (a fingerprint holds the abstract: while the open still reads them the count is not known, and the row says no number)
  if (baseline && abstractsLoading() && s === get()) add('evidence-changes', 'gap', 'library', 'Records changed since the baseline', undefined, { go: 'library:changes' });
  else {
    const moved = baseline ? recordChanges(baseline.papers, papers.map(p => recordFingerprint(s, p))).length : 0;
    add('evidence-changes', 'gap', 'library', `${moved} ${moved === 1 ? 'record' : 'records'} changed since the baseline`, moved, { go: 'library:changes' });
  }

  // a search not fully retrieved, named with what it lacks; one whose run records why (a PMID with no summary) is a gap, not a block
  const partial = (s.searches || []).filter(r => r.status === 'partial');
  const short = r => { const t = Number(r.total), g = Number(r.retrieved); return `${r.name || r.source || 'A search'}${r.date ? ` (${r.date})` : ''}${Number.isFinite(t) && Number.isFinite(g) ? `: ${g.toLocaleString('en')} of ${t.toLocaleString('en')} retrieved` : ' not fully retrieved'}`; };
  if (partial.length === 1) add('partial-search', partial[0].warnings?.length ? 'gap' : 'block', 'search', short(partial[0]), 1);
  else add('partial-search', partial.every(r => r.warnings?.length) ? 'gap' : 'block', 'search', `${partial.length} searches not fully retrieved`, partial.length);

  const freshList = papers.filter(p => p.isNew && !s.screening?.[p.id]), fresh = freshList.length;
  if (reviewWork) add('new-records', 'gap', 'screening', `${fresh} new ${fresh === 1 ? 'record' : 'records'} from repeated searches`, fresh, idsOf(freshList));
  const unscreened = papers.filter(p => !s.screening?.[p.id]).length;
  if (reviewWork) add('unscreened', 'gap', 'screening', `${plural(unscreened, 'record', 'records')} not screened at title and abstract`, unscreened);
  // uncertain at title and abstract is screening left; a record awaiting classification (PRISMA 2020: a language, a report not found) is an
  // end of its own, said as that (31 Oct 2026: six non-English records read as "6 screening decisions uncertain")
  const uncertain = review ? review.taOpen.filter(p => s.screening?.[p.id]?.decision === 'uncertain').length : papers.filter(p => s.screening?.[p.id]?.decision === 'uncertain').length;
  if (reviewWork) add('uncertain', 'block', 'screening', `${plural(uncertain, 'record', 'records')} uncertain at title and abstract`, uncertain);
  if (reviewWork && review) {
    add('fulltext-waiting', 'gap', 'screening', `${plural(review.waiting.length, 'record', 'records')} waiting for a full-text decision`, review.waiting.length, idsOf(review.waiting));
    add('fulltext-uncertain', 'gap', 'screening', `${review.ftUncertain.length} ${review.ftUncertain.length === 1 ? 'record' : 'records'} uncertain at full text`, review.ftUncertain.length, idsOf(review.ftUncertain));
    add('awaiting', 'gap', 'screening', `${review.awaiting.length} ${review.awaiting.length === 1 ? 'record' : 'records'} awaiting classification`, review.awaiting.length, idsOf(review.awaiting));
  }

  const noExtractList = inc.filter(p => !done.has(p.id)), noExtract = noExtractList.length;
  if (reviewWork) add('not-extracted', 'gap', 'extraction', `${noExtract} included ${noExtract === 1 ? 'study' : 'studies'} not extracted`, noExtract, idsOf(noExtractList));
  // A value the model read and a person accepted is not the same as one a
  // person checked against the source; the plan keeps those axes apart.
  const un = unverified(s);
  const unPapers = un.values ? proofTotals(s).values.unverifiedStudies : [];
  if (reviewWork) add('unverified-values', 'gap', 'extraction', `${un.values} model-read ${un.values === 1 ? 'value' : 'values'} not verified against source`, un.values, { ids: unPapers });
  add('unchecked-patients', 'gap', 'patients', `${un.patients} model-read patient ${un.patients === 1 ? 'row' : 'rows'} not checked`, un.patients);
  add('unchecked-notes', 'gap', 'notes', `${un.notes} unchecked model ${un.notes === 1 ? 'note' : 'notes'}`, un.notes, { go: 'notes:reading-notes' });
  add('unchecked-footnotes', 'gap', 'certainty', `${un.footnotes} model-drafted GRADE ${un.footnotes === 1 ? 'footnote' : 'footnotes'} not checked`, un.footnotes);

  const noAppraiseList = inc.filter(p => !appraised(s, p)), noAppraise = noAppraiseList.length;
  if (reviewWork) add('not-appraised', 'gap', 'appraisal', `${noAppraise} included ${noAppraise === 1 ? 'study' : 'studies'} not appraised`, noAppraise, idsOf(noAppraiseList));
  // checked by a person: model reviewers (sweeps, value checks, an agent's review) never count (lib/review-state.mjs personChecks)
  if (reviewWork && review) {
    const pc = personChecks(s, inc), left = pc.items - pc.checked;
    // with lists, checked in Screening › Verify (W13)
    if (pc.items) add('person-check', 'gap', pc.lists?.length ? 'screening' : 'extraction', pc.checked ? `${left} of ${pc.items} not checked by a person` : 'Not checked by a person', left,
      pc.models.length ? { tip: `Checked only by ${pc.models.join(', ')}` } : {});   // short; the models in the tooltip (31 Oct 2026)
  }

  const patients = patientReports(s);
  if (patientDataEnabled(s) && patients.length) {
    const ex = survivalRowsFrom(patients, columnsOf(s, 'patients', { fallback: DEFAULT_COLUMNS })).excluded.length;
    add('missing-time', 'block', 'patients', `${ex} ${ex === 1 ? 'patient' : 'patients'} missing time or event`, ex);
  }

  // one patient in several reports (docs/Patient_Reports_2026-12.md): a case not yet confirmed is counted row by row; a confirmed case's
  // reports that disagree on a column take the rule's value until a person decides; a column filled from another report mixes two reports
  if (patientDataEnabled(s) && hasCases(s)) {
    let possible = 0, disagree = 0, filled = 0;
    for (const c of casesOf(s)) {
      if (!c.counted) { possible++; continue; }
      for (const [col, pick] of picksOf(c, s)) {
        if (pick.by !== 'decision' && new Set(c.members.filter(m => !emptyCell(m[col])).map(m => String(m[col]).trim().toLowerCase())).size > 1) disagree++;
        if (pick.by === 'rule' && pick.row !== c.source && !emptyCell(pick.row[col])) filled++;
      }
    }
    add('possible-duplicates', 'gap', 'patients', `${possible} possible duplicate ${possible === 1 ? 'patient' : 'patients'} not confirmed`, possible);
    add('reports-disagree', 'gap', 'patients', `${disagree} ${disagree === 1 ? 'value differs' : 'values differ'} between reports of one patient`, disagree);
    add('filled-from-report', 'gap', 'patients', `${filled} ${filled === 1 ? 'value' : 'values'} filled from another report of the patient`, filled);
  }

  const unidList = papers.filter(p => p.unidentified), unid = unidList.length;
  add('unidentified', 'gap', 'library', `${unid} ${unid === 1 ? 'file' : 'files'} not identified as a paper`, unid, idsOf(unidList));
  // a registry-only trial has no paper: its registry record is the source, so it needs no PDF (1 Nov 2026)
  const noPdfList = inc.filter(p => pdfRank(p) < 2 && !isRegistryRecord(p)), noPdf = noPdfList.length;
  if (reviewWork) add('pdf-check', 'gap', 'library', `${noPdf} included ${noPdf === 1 ? 'study needs' : 'studies need'} a PDF availability check`, noPdf, idsOf(noPdfList));

  if (inputs.survivalInputStatus(s) === 'stale' && !updatesItself('survival', 'stale')) add('analysis-stale', 'block', 'analysis', 'Survival analysis inputs changed');
  if (inputs.survivalInputStatus(s) === 'untracked') add('analysis-untracked', 'gap', 'analysis', 'Survival analysis has no saved input record');
  const stalePrimary = savedAnalyses(s).filter(a => isStale(a, s)).length;
  add('analysis-stale', 'block', 'analysis', `${stalePrimary} primary analyses have changed inputs`, stalePrimary);
  for (const a of s.advancedAnalyses || []) { const st = inputs.advancedInputStatus(a, s); if (st !== 'current' && !updatesItself(`advanced:${a.id}`, st)) add('analysis-stale', 'block', 'advancedAnalysis', `${a.result.title}: inputs ${st === 'stale' ? 'changed' : 'untracked'}`); }
  if (s.trialOperations) {
    for (const text of inputs.trialReadiness(s).issues) add('trial', 'gap', 'trialOperations', text);
    const overdue = inputs.visitStatus(s).filter(v => v.status === 'overdue').length;
    add('visits-overdue', 'gap', 'trialOperations', `${overdue} scheduled visits overdue`, overdue);
  }
  if (inputs.pooledInputStatus(s) === 'stale') add('analysis-stale', 'block', 'analysis', 'Pooled analysis predates accepted inputs');
  if (inputs.pooledInputStatus(s) === 'untracked') add('analysis-untracked', 'gap', 'analysis', 'Pooled analysis has no saved input record');

  const ms = s.manuscript?.blocks || [];
  const all = ms.length ? checks.module()?.manuscriptFindings(s) : null;
  if (all) {
    // the typed reference list's errors are a row of their own, which lands on the list's findings (lib/reference-list.mjs)
    const issues = all.filter(i => !i.kind.startsWith('ref-'));
    const errors = issues.filter(i => i.severity === 'error').length;
    const warns = issues.filter(i => i.severity === 'warn').length;
    const cites = all.filter(i => i.kind.startsWith('ref-') && i.severity === 'error').length;
    add('manuscript-errors', 'block', 'manuscript', `${errors} manuscript ${errors === 1 ? 'error' : 'errors'}`, errors);
    add('manuscript-warnings', 'gap', 'manuscript', `${warns} manuscript ${warns === 1 ? 'warning' : 'warnings'}`, warns);
    add('citation-check', 'block', 'manuscript', `${cites} reference list ${cites === 1 ? 'error' : 'errors'}`, cites);
  }

  const flow = prismaNeeded(s, prismaDrawn(s)), blank = flow.total - flow.filled;   // the counts the flow draws, as Submission readiness counts them
  if (papers.length && reviewWork) add('prisma-blank', 'gap', 'reporting', `${blank} PRISMA ${blank === 1 ? 'count' : 'counts'} blank`, blank);

  // ---- ethics (lib/governance.mjs): approvals expiring, reports due, amendments awaiting approval, within 90 days ----
  for (const e of ethicsAttention(s)) out.push({ kind: 'ethics', severity: e.severity, view: e.view, go: e.go, text: e.text });

  // ---- case report (lib/case-report.mjs): consent, identifiers, empty sections ----
  if (researchType(s).id === 'case-report') for (const u of inputs.caseIssues(s)) add('case', u.severity, 'case', u.text, u.n);

  // ---- submission (lib/submissions.mjs): a revision due, a chase day reached, a decision letter not read; nothing on elapsed time alone ----
  // read through the task sync: a chase ticked done on the Tasks page is not asked for again
  for (const u of submissionAttention(submissionTasks(s.submissions, s.todos).submissions, dateValue(new Date()))) out.push({ kind: u.go === 'submissions:read' ? 'letter' : u.severity === 'block' ? 'revision-due' : 'chase', severity: u.severity, view: u.view, text: u.text, ...(u.label ? { label: u.label } : {}), ...(u.go ? { go: u.go } : {}), ...(u.attemptId ? { ids: [u.attemptId] } : {}) });

  // ---- figure checks (lib/figure-watch.mjs): the cached block and gap findings, at most three, then "N more figure checks"; never runs detection here ----
  for (const f of figureAttention(s)) out.push({ kind: f.coverage ? 'coverage' : typeof f.go === 'string' && f.go.startsWith('files:') ? 'drift' : 'figure', ...f });

  const visible = new Set(visibleViews(s));
  return out.filter(x => visible.has(x.view))
    .sort((a, b) => (a.severity === 'block' ? 0 : 1) - (b.severity === 'block' ? 0 : 1));
}

export { ago };

// a search in Recent: its source and count, not its strategy (many lines; Search shows it)
function searchLine(r) {
  const n = r.retrieved ?? r.total;
  return `Searched ${r.source || 'PubMed'}${n >= 0 ? `: ${(+n).toLocaleString('en-US')} record${n == 1 ? '' : 's'}` : ''}`;
}

// Many checked cells share one workbook timestamp and study, including cells in different storage buckets. An item is { ref, at }.
function checkedBatches(s) {
  const byTime = new Map(), batches = [], checked = [];
  const compare = (a, b) => b.at.localeCompare(a.at) || String(a.ref.study).localeCompare(String(b.ref.study));
  for (const ref of cellsOf(s)) { const at = cellVerifiedAt(s, ref); if (at) checked.push({ ref, at }); }
  for (const value of checked) {
    let studies = byTime.get(value.at);
    if (!studies) {
      studies = new Map();
      byTime.set(value.at, studies);
    }
    const batch = studies.get(value.ref.study);
    if (batch) batch.count++;
    else {
      const first = { value, count: 1 };
      studies.set(value.ref.study, first);
      batches.push(first);
    }
  }
  batches.sort((a, b) => compare(a.value, b.value));
  // Distinct legacy identifiers can collate equally. Preserve their original interleaving in the stable sort.
  if (batches.some((b, i) => i && compare(batches[i - 1].value, b.value) === 0)) {
    return checked.sort(compare).map(value => ({ value, count: 1 }));
  }
  return batches;
}

/** The last few things done in the project, newest first, from timestamps it already keeps. */
function recentActivityOf(s, limit = 6) {
  const out = [];
  for (const r of (s.searches || []).slice(-6))
    out.push({ at: r.at, view: 'search', text: searchLine(r) });
  if (s.survival?.at) out.push({ at: s.survival.at, view: 'analysis', text: 'Time-to-event analysis run' });
  if (s.analysis?.at) out.push({ at: s.analysis.at, view: 'analysis', text: `Pooled ${s.analysis.measure || 'effect'} run` });
  for (const a of savedAnalyses(s)) if (a.at) out.push({ at: a.at, view: 'analysis', text: `${a.result.title || a.kind} kept` });
  for (const a of s.advancedAnalyses || []) if (a.at) out.push({ at: a.at, view: 'advancedAnalysis', text: `${a.result.title} kept` });
  // every checked value, newest first and a study's values of one moment together, so a run on one study reads as one line (groupRecent)
  const vals = checkedBatches(s);
  const byId = new Map((s.papers || []).map(p => [p.id, p]));
  // A field is named by its column label and study, never by its internal id.
  const labelOf = new Map((s.templates || []).flatMap(t => (t.columns || []).map(c => [c.id, c.label || c.name || c.id])));
  for (const f of fields()) if (!labelOf.has(f.id)) labelOf.set(f.id, f.label || f.id);
  for (const { value: { ref: r, at }, count } of vals) {
    const id = r.column, arm = /^arm(\d+)$/.exec(r.arm || '')?.[1];
    const study = byId.get(r.study)?.label;
    out.push({ at, view: 'extraction', text: `Extracted ${labelOf.get(id) || id}${arm ? ` (arm ${arm})` : ''}${study ? `, ${study}` : ''}`,
      group: { key: `extract:${r.study}`, count, verb: 'Extracted', many: 'values', subject: study || '' } });
  }
  for (const d of logTail(s, 'screening', 200))
    if (!d.scenario && (d.action === 'decide' || d.action === 'change' || d.action === 'resolve')) {   // a protocol scenario's are not main's
      const verb = d.decision === 'include' ? 'Included' : d.decision === 'exclude' ? 'Excluded' : 'Marked uncertain';
      out.push({ at: d.at, view: 'screening', text: `${verb} ${byId.get(d.id)?.label || 'a record'}${d.reason ? ` (${d.reason})` : ''}`, group: { key: `screen:${verb}`, verb, many: 'records' } });
    }
  for (const v of (s.protocolVersions || []).slice(-1)) out.push({ at: v.at, view: 'protocol', text: `Protocol version ${v.v} frozen` });
  for (const t of (s.todos || []).filter(t => t.done && t.at).slice(-2)) out.push({ at: t.at, view: 'overview', text: `To do: ${t.text}` });
  // Runs of the same screening decision read as one line ("Included 10 records"), and so do the values extracted from one study ("Extracted
  // 26 values · Akgun 2024"), not one row each; the newest time stands for the run (lib/overview-model.mjs groupRecent).
  return groupRecent(out.filter(r => r.at).sort((a, b) => b.at.localeCompare(a.at)), { within: 3600000 }).slice(0, limit);
}

// ---- once per change ----------------------------------------------------------
// Overview asks for these several times per paint and the status bar on every
// store change; each walks every record and value (50,000 cells take ~20 ms).
// The live project answers from the last computation until it changes (its
// version counts every update); any other state is computed fresh.
function perVersion(fn, sections) {
  const memo = keptBySections(fn, (...args) => `${checksKey()}\u0000${args.join('\u0000')}`, { name: fn.name, sections });   // an answer given before the checks arrived is not kept
  return (s = get(), ...args) => memo(s, ...args);
}
// the sections each reads (app/test/memo-sections.test.mjs): the checks read most of the project, the manuscript included
const S_UNVERIFIED = ['cellProofs', 'grade', 'notes', 'participants', 'valueChecks', 'values'];
const S_UNRESOLVED = ['advancedAnalyses', 'analyses', 'analysis', 'appraisalByStudy', 'appraisalTool', 'assessments', 'cellProofs', 'checklistChoice', 'customFields', 'customInstruments', 'datasetAnalyses', 'ethics', 'evidenceBaselines', 'fulltext', 'grade', 'ipdColumns', 'manuscript', 'merged', 'multiArm', 'notes', 'outcomes', 'paper', 'papers', 'participants', 'prisma', 'prismaArms', 'prismaIpd', 'prismaNotes', 'project', 'protocol', 'reviewLedger', 'reviews', 'robReview', 'robSweeps', 'screening', 'searches', 'settings', 'submissions', 'survival', 'swim', 'synthesis', 'templates', 'todos', 'trialOperations', 'valueChecks', 'values', 'verification'];
const S_FUNNEL = ['analysis', 'assessments', 'customFields', 'fulltext', 'ipdColumns', 'merged', 'multiArm', 'outcomes', 'papers', 'participants', 'project', 'proposals', 'protocol', 'robReview', 'screening', 'searches', 'settings', 'survival', 'templates', 'todos', 'values'];
const S_RECENT = ['advancedAnalyses', 'analysis', 'customFields', 'datasetAnalyses', 'multiArm', 'outcomes', 'papers', 'project', 'protocol', 'protocolVersions', 'screeningLog', 'searches', 'settings', 'survival', 'templates', 'todos', 'values'];
export const unverified = perVersion(unverifiedOf, S_UNVERIFIED);
export const unresolved = perVersion(unresolvedOf, S_UNRESOLVED);
export const funnel = perVersion(funnelOf, s => [...S_FUNNEL, ...modeSections(s)]);
export const recentActivity = perVersion(recentActivityOf, S_RECENT);
