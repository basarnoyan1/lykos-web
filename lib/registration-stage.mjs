// The stage at submission describes work already done, including retained work before a planned re-run (§A5a).
import { databaseName, foldName } from './databases.mjs';
import { lib_dates$plural as plural } from "../boot.mjs";
import { lib_review_studies$reviewStudies as reviewStudies } from "../boot.mjs";
import { lib_screen$queue as queue } from "../boot.mjs";

import { lib_cells$addressOf as addressOf, lib_cells$cellsOf as cellsOf, lib_cells$cellWrittenAt as cellWrittenAt, lib_cells$olderValueOf as olderValueOf, lib_cells$patientReports as patientReports, lib_cells$valueOf as valueOf, lib_cells$addressParts as addressParts } from "../boot.mjs";
import { lib_history_log$logOf as logOf } from "../boot.mjs";
const LABELS = {
  pilot: 'Pilot work', searching: 'Formal searching/study identification', screening: 'Screening search results against inclusion criteria',
  extraction: 'Data extraction or receipt of IPD', appraisal: 'Risk of bias/quality assessment', synthesis: 'Data synthesis',
};
const vals = o => Object.values(o || {});
const entries = o => Object.entries(o || {});
const final = x => x?.final === true || x?.status === 'final';
const has = x => typeof x === 'number' ? Number.isFinite(x) : typeof x === 'string' && x.trim() !== '';
const nonempty = x => x && typeof x === 'object' && Object.keys(x).length > 0;
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
const printDay = d => dateFormat.format(new Date(d + 'T12:00:00Z'));

// Count each logical item once, even when both its current row and a history or mirror describe it.
function tally() {
  const keys = new Set();
  let first = '', last = '';
  return { keys, add(key, at) {
    keys.add(key);
    const iso = typeof at === 'string' && at.match(/^(\d{4}-\d{2}-\d{2})(?:$|T| )/)?.[1];
    if (iso && Number.isFinite(Date.parse(iso))) {
      if (!first || iso < first) first = iso;
      if (!last || iso > last) last = iso;
    }
  }, row(id, unit, completed, detail = '') {
    const dates = first ? `, first ${printDay(first)}, last ${printDay(last)}` : keys.size ? ', dates unrecorded' : '';
    return { id, label: LABELS[id], started: keys.size > 0, completed: keys.size > 0 && completed,
      evidence: plural(keys.size, unit) + dates + (detail ? '. ' + detail : '') };
  } };
}

function searching(s) {
  const count = tally(), searched = new Set();
  const normalize = x => foldName(databaseName(typeof x === 'string' ? x : x?.database || x?.source || x?.name || ''));
  const planned = new Set();
  for (const x of s.protocol?.plannedSources || []) if (normalize(x)) planned.add(normalize(x));
  function log(run, src) {
    count.add(count.keys.size, run.date || run.at);
    if (src && !['failed', 'partial'].includes(run.status) && !run.partial && !run.error && !run.exploratory && !run.previousVersion) searched.add(src);
  }
  for (const run of s.searches || []) log(run, normalize(run));
  for (const set of s.searchSets || []) {
    const src = normalize(set);
    if (set.registered && src) planned.add(src);
    for (const run of set.baselineRuns || []) log(run, src);
    for (const stratum of set.strata || []) for (const run of stratum.runs || []) log(run, src);
  }
  const done = [...planned].filter(src => searched.has(src)).length;
  const detail = planned.size ? `${done} of ${planned.size} planned sources searched` : 'Planned sources unrecorded';
  return count.row('searching', 'logged run', planned.size > 0 && done === planned.size, detail);
}

function screening(s) {
  const count = tally();
  for (const [id, d] of entries(s.screening)) if (d?.decision) count.add(id, d.at);
  for (const [id, reviewers] of entries(s.dual?.ta)) for (const d of vals(reviewers)) if (d?.decision) count.add(id, d.at);
  for (const d of logOf(s, 'screening')) if (d.stage === 'ta' && d.id && (d.decision || d.prior)) count.add(d.id, d.at);
  const open = queue(s, 'ta').open.length + queue(s, 'ft').open.length;
  return count.row('screening', 'screened record', !!s.papers?.length && open === 0,
    `${plural(open, 'decision')} outstanding across both stages`);
}

function extraction(s, included) {
  const count = tally(), accepted = new Set();
  const addCell = (k, v, acceptedValue = false) => {
    if (!k.includes(':') || !v) return;
    count.add(k, v.at);
    if (acceptedValue) accepted.add(v.paper_id || addressParts(k).study);
  };
  for (const r of cellsOf(s)) {
    const v = valueOf(s, r);
    if (!v) continue;
    const value = v.availability !== 'not_found' && [v.reported, v.value, olderValueOf(s, r)].some(has);
    if (value || v.availability === 'not_found') addCell(addressOf(r), { at: cellWrittenAt(s, r), paper_id: r.study }, value);
  }
  for (const [k, cell] of entries(s.doubleExtraction?.entries)) for (const v of vals(cell)) if (has(v?.value)) addCell(k, v);
  for (const [k, v] of entries(s.proposals)) if (has(v?.value) || v?.availability === 'not_found') addCell(k, v);
  for (const e of s.extractionLog || []) if (e.key && ['lock', 'amend'].includes(e.action)) addCell(e.key, e);
  for (const p of patientReports(s)) if (p.study_id) { count.add('ipd:' + p.id, p.at || p.updatedAt); accepted.add(p.study_id); }
  for (const p of s.ipdProposals || []) if (vals(p.cells).some(has)) count.add('ipd:' + p.id, p.at);
  const n = included.filter(p => accepted.has(p.id)).length;
  return count.row('extraction', 'extraction item', n > 0 && n === included.length, `${n} of ${included.length} included studies with recorded data`);
}

// Legacy judgments can be scalar answers or an object with the judgment and its support.
const appraisalMeta = new Set(['at', 'by', 'id', 'createdAt', 'updatedAt', 'note', 'notes', 'status', 'date', 'tool', 'toolId', 'version']);
const isAnswer = v => has(v) || has(v?.value) || has(v?.judgement) || has(v?.judgment);
const hasAnswers = row => entries(row).some(([k, v]) => !appraisalMeta.has(k) && isAnswer(v));

function appraisal(s, included) {
  const count = tally(), judged = new Set();
  for (const [id, rec] of entries(s.assessments)) {
    // Older records are flat RoB 2 judgments, newer ones group them by instrument.
    if (hasAnswers(rec) || entries(rec).some(([k, v]) => !appraisalMeta.has(k) && nonempty(v) && hasAnswers(v))) {
      count.add(id, rec.at); judged.add(id);
    }
  }
  for (const [id, byTool] of entries(s.robReview?.records)) for (const levels of vals(byTool)) for (const r of vals(levels)) {
    if (r && [r.a, r.b, r.model, r.resolved].some(hasAnswers)) {
      count.add(id, r.consensus?.at || r.at); judged.add(id);
      for (const resolution of vals(r.resolved)) count.add(id, resolution?.at);
    }
  }
  for (const [id, byTool] of entries(s.robSweeps?.studies)) for (const readings of vals(byTool)) for (const sweep of vals(readings)) {
    if (vals(sweep?.domains).some(d => has(d?.judgement))) count.add(id, sweep.at);
  }
  const n = included.filter(p => judged.has(p.id)).length;
  return count.row('appraisal', 'appraised record', n > 0 && n === included.length, `${n} of ${included.length} included studies with recorded judgments`);
}

function synthesis(s) {
  const count = tally();
  let completed = false;
  function add(r, fallback) {
    if (!nonempty(r)) return;
    count.add(r.id ? `id:${r.id}` : fallback, r.at || r.ran || r.builtAt);
    completed ||= final(r);
  }
  for (const [i, r] of entries(s.analysisRuns)) add(r, 'run:' + i);
  const pooled = r => r && (Number.isFinite(r.estimate) || Number.isFinite(r.est) || r.k > 0 || r.svg || nonempty(r.figures));
  if (pooled(s.analysis)) add(s.analysis, 'pooled:primary');
  for (const [k, r] of entries(s.analyses)) if (pooled(r)) add(r, 'pooled:' + k);
  for (const group of ['datasetAnalyses', 'advancedAnalyses']) for (const [i, r] of entries(s[group])) {
    if (nonempty(r?.result)) add(r, group + i);
  }
  for (const [i, r] of entries(s.propensityAnalyses)) if (r?.nRetained != null || nonempty(r?.balance)) add(r, 'propensity:' + i);
  if (s.survival?.n > 0 || nonempty(s.survival?.km) || nonempty(s.survival?.ext?.km)) add(s.survival, 'survival');
  if (s.dta?.k > 0 || nonempty(s.dta?.biv)) add(s.dta, 'dta');
  if (nonempty(s.nma?.result)) add(s.nma.result, 'nma');
  const external = s.externalOutputs?.analysis;
  if (external?.run?.id) add(external.run, 'external');
  else if (external?.file && (has(external.ran) || external.analyses > 0 || external.sections?.length)) add(external, 'external');
  return count.row('synthesis', 'analysis run', completed);
}

/** A signed-off step can add to observed progress. The public operation only appends an affirmative mark with its reason. */
export function attestReviewStage(registration, id, mark, reason) {
  if (!Object.hasOwn(LABELS, id) || !['started', 'completed'].includes(mark)) throw new Error('Choose a stage to mark started or completed.');
  if (typeof reason !== 'string' || !reason.trim()) throw new Error('Record a note for this stage.');
  return { ...registration, stageAttestations: [...(registration?.stageAttestations || []), { id, mark, note: reason.trim() }] };
}

/** Six registry rows in published order. Supply the joined project, including analysisRuns and the full screening history. */
export function reviewStageEvidence(s = {}) {
  if (s.$sections) throw new Error('Load the joined project before deriving the review stage.');
  const runs = Object.getOwnPropertyDescriptor(s, 'analysisRuns');
  // The UI's non-enumerable trap can't answer synchronously. The CLI's enumerable accessor reads and verifies its shard.
  if (runs?.get && !runs.enumerable) throw new Error('Load the analysis runs before deriving the review stage.');
  const pilot = tally(), versions = s.protocolVersions || [], included = reviewStudies(s).studies;
  versions.forEach((v, i) => pilot.add(i, v.at));
  const rows = [pilot.row('pilot', 'protocol version', versions.some(final)), searching(s), screening(s), extraction(s, included), appraisal(s, included), synthesis(s)];
  for (const a of s.registration?.stageAttestations || []) {
    const row = rows.find(r => r.id === a?.id);
    if (!row || !['started', 'completed'].includes(a.mark) || typeof a.note !== 'string' || !a.note.trim()) continue;
    row.started = true;
    if (a.mark === 'completed') row.completed = true;
    row.evidence += `. Author marked ${a.mark}: ${a.note.trim()}`;
  }
  return rows;
}

export function registryEligibility(form, rows) {
  const id = typeof form === 'string' ? form : form?.id;
  const advanced = rows.filter(r => ['extraction', 'appraisal', 'synthesis'].includes(r.id) && r.started);
  if (!['prospero', 'prospero2020', 'prospero2025'].includes(id) || !advanced.length) return { status: 'no stage notice', notice: '', alternative: '' };
  return { status: 'not eligible as stated', alternative: 'osf',
    notice: `PROSPERO is unlikely to accept this review. Work already started: ${advanced.map(r => r.label).join(', ')}. PROSPERO guidance for human studies: “Submissions must be made before data extraction commences (from October 2019)”. Consider the OSF Generalized Systematic Review form.` };
}

export function rerunDisclosure(state, rows = reviewStageEvidence(state)) {
  const reg = state.registration || {};
  if (!reg.rerunPlanned) return '';
  const prior = rows.some(r => r.started) ? 'The stage table includes work undertaken before registration. ' : '';
  const scope = typeof reg.rerunPlanned === 'string' ? reg.rerunPlanned : reg.rerunScope;
  return prior + 'Planned repeat work: ' + (scope?.trim() || '[to complete]') + '.';
}
