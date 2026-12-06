// Where a review stands, counted once for every reader (31 Oct 2026, owner: "the Overview misrepresents a nearly finished review"): the
// Overview's stages and Submission readiness (lib/overview-facts.mjs), Needs attention (lib/progress.mjs), Getting started's steps and the
// next step (lib/guide-steps.mjs, lib/research-workflow.mjs) and the MCP overview (tools/mcp/overview.mjs) read these, so the app and an
// agent cannot give two answers.
//
//   reviewStudies(s)        the included trials, not records: a study is a trial with a full-text include (a title/abstract include only
//                           when the review has no full-text stage), its linked reports (op report_of) counted apart; the records still
//                           waiting for a full-text decision, uncertain at full text, or awaiting classification are said as such
//   studyAppraisal(...)     a study's risk-of-bias answers as the Appraisal page reads them (lib/rob-review.mjs effectiveAnswers), its
//                           overall the recorded one, else the one the project's rule gives (lib/rob-overall.mjs derivedOverall)
//   personChecks(s, ...)    what a person (never a model) has recorded as checked: reviewLedger entries marked `person: true` and each
//                           person's own checks (lib/person-checks.mjs), counted by the verification lists when the project has them
//   externalOutputs(s)      analyses and a manuscript built outside Lykos by the project's own scripts, registered with the change op
//                           register_output (tools/lykos-register.mjs), and whether the data changed after they were built
// Pure: state in, facts out.
import { lib_rob_review$effectiveAnswers as effectiveAnswers, lib_rob_review$STUDY as STUDY } from "../boot.mjs";
import { instrumentFor } from './study-instrument.mjs';
import { derivedOverall, robOverallRule } from './rob-overall.mjs';
import { lib_dates$day as day } from "../boot.mjs";

export { lib_review_studies$AWAITING as AWAITING, lib_review_studies$reviewStudies as reviewStudies, lib_review_studies$byPerson as byPerson } from "../boot.mjs";
// a person's checks: the review ledger's person entries and each person's own checks, by verification list when the project has lists
export { personChecks } from './person-checks.mjs';
import { personChecks as listAware } from './person-checks.mjs';
import { usePersonChecks } from './progress.mjs';
usePersonChecks(listAware);
import { lib_review_studies$reviewStudies as reviewStudies, lib_review_studies$perVersion as perVersion } from "../boot.mjs";
import { runInputsNow } from './run-inputs.mjs';
import { lib_cells$cellsOf as cellsOf, lib_cells$hasCell as hasCell, lib_cells$cellWrittenAt as cellWrittenAt } from "../boot.mjs";

/**
 * A study's risk of bias: { tool, answers, overall, derived, complete, started }. `checks` is the project's .lykos/build.json "checks" (its
 * "robOverall" rule); `rule` a rule already chosen wins. An overall nobody recorded is the one the rule gives from the domains, marked `derived`.
 */
export function studyAppraisal(s, paperId, { checks = null, rule = null } = {}) {
  const tool = instrumentFor(s, paperId), answers = effectiveAnswers(s, paperId, tool.id, STUDY).answers;
  const domains = tool.domains || [], judged = domains.filter(d => answers[d.id]).length;
  let overall = tool.overall ? answers.overall || '' : '', derived = false;
  if (tool.overall && !overall && judged === domains.length && domains.length) {
    const d = derivedOverall(tool, answers, rule || robOverallRule(checks, tool.id));
    if (d.value) { overall = d.value; derived = true; }
  }
  const complete = domains.length > 0 && judged === domains.length && (!tool.overall || Boolean(overall));
  return { tool, answers: overall && tool.overall ? { ...answers, overall } : answers, overall, derived, complete, started: judged > 0 || Boolean(answers.overall) };
}

/** Risk of bias over the studies: { of, complete, started, derived } (derived: complete with the overall from the project's rule). */
export function appraisalCount(s, studies, opts = {}) {
  let complete = 0, started = 0, derived = 0;
  for (const p of studies) { const a = studyAppraisal(s, p.id, opts); if (a.complete) complete++; if (a.started) started++; if (a.complete && a.derived) derived++; }
  return { of: studies.length, complete, started, derived };
}

// ---- outputs built outside Lykos ---------------------------------------------------------------------------------------------------

export const EXTERNAL_KINDS = Object.freeze(['analysis', 'manuscript']);

/**
 * The cited analysis run and manuscript (s.externalOutputs, op register_output), each with what changed in the data after it was
 * built (`builtAt`): `after.studies` the studies whose inclusion decision was written later (a new include, or a note added to one), `after.values` the values of included studies written
 * later; `days` their dates as the app writes them (lib/dates.mjs day, on the day `now`). { analysis, manuscript } (null when none is registered).
 */
export const externalOutputs = (s, studies, now = Date.now()) => {
  const inputs = runInputsNow(s), k = inputs ? `${inputs.inputHash}|${inputs.dataHash || ''}` : '';
  return studies ? outputsOf(s, studies, now, inputs) : outputsNow(s, now, k, inputs);
};
// The cited run is current by content (row 63 (a): a value written that no input of the run reads made it read "data changed since"):
// lib/run-inputs.mjs answers { inputHash, dataHash } once the inputs are known for this version; a tool outside the app primes them first.
/**
 * For a tool outside the app: when the cited change run reads stale by the times of writes, look its inputs up (lib/change-records.mjs,
 * about 0.6 s on Sham), so externalOutputs then answers by content. Nothing is read when the run is current by time or has no input hash.
 */
export async function primeRunInputs(s, studies) {
  const e = s?.externalOutputs?.analysis;
  if (!e?.run?.inputHash || !s.synthesis?.change || !externalOutputs(s, studies).analysis?.stale) return false;
  const { changeInputs } = await import('./change-records.mjs');
  changeInputs(s);
  return true;
}
// the review's own studies: once per version of the open project, day and inputs known (a pass over every value, 40 ms of each Analysis paint)
const S_OUTPUTS = ['externalOutputs', 'fulltext', 'papers', 'screening', 'values'];   // the sections it reads (memo-sections.test.mjs)
const outputsNow = perVersion((s, now, k, inputs) => outputsOf(s, reviewStudies(s).studies, now, inputs), (now, k) => `${new Date(now).toDateString()}|${k}`, { name: 'outputsNow', sections: S_OUTPUTS });
function outputsOf(s, studies, now, inputs = null) {
  const reg = s.externalOutputs || {}, out = {};
  for (const kind of EXTERNAL_KINDS) {
    const e = reg[kind];
    if (!e || typeof e !== 'object' || !e.file) { out[kind] = null; continue; }
    const at = String(e.builtAt || e.at || ''), after = afterOf(s, studies, at);
    const days = { built: day(e.builtAt || e.at, now), ran: day(e.ran || e.builtAt || e.at, now), checked: day(e.numberCheck?.date || e.builtAt || e.at, now) };
    let stale = Boolean(at) && (after.studies > 0 || after.values > 0), same = 'unknown';
    // a cited change run is stale by its inputs, not by the times of writes (the data hash when both have it; the full one otherwise)
    if (kind === 'analysis' && e.run?.inputHash && inputs?.inputHash) {
      same = e.run.dataHash && inputs.dataHash ? (e.run.dataHash === inputs.dataHash ? 'same' : 'changed') : (e.run.inputHash === inputs.inputHash ? 'same' : 'changed');
      stale = same === 'changed';
    }
    // stale by write times, inputs not yet known: the Overview says it is checking and looks them up (views/overview.mjs checkRunInputs)
    const checking = kind === 'analysis' && stale && same === 'unknown' && Boolean(e.run?.inputHash && s.synthesis?.change);
    out[kind] = { ...e, days, after: { ...after, text: afterText(after) }, stale, inputs: same, checking };
  }
  return out;
}

// the review's inclusion decisions and values written after `at` (an ISO time): the times are gathered once per version of the open project
// and set of studies (one pass over every value; the Manuscript page asks for each of its 26 outputs' build times, 3 Nov 2026), then each
// question is a search in them
const S_TIMES = ['fulltext', 'papers', 'screening', 'values'];   // the sections it reads (memo-sections.test.mjs)
const timesOf = perVersion((s, studies) => {
  const ids = new Set(studies.map(p => p.id)), values = [];
  const cells = cellsOf(s).filter(r => ids.has(r.study) && hasCell(s, r));
  for (const r of cells) values.push(cellWrittenAt(s, r));
  values.sort();
  const decisions = studies.map(p => ({ at: String((s.fulltext?.[p.id] || s.screening?.[p.id])?.at || ''), label: p.label || p.id }));
  // whose values were written after a time: sorted once, when some were
  let byTime = null;
  const studiesAfter = at => {
    if (!byTime) {
      const label = new Map(studies.map(p => [p.id, p.label || p.id]));
      byTime = [];
      for (const r of cells) byTime.push([cellWrittenAt(s, r), label.get(r.study)]);
      byTime.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
    }
    const n = countAfter(values, at);
    return [...new Set(byTime.slice(byTime.length - n).map(x => x[1]))];
  };
  return { values, decisions, studiesAfter };
}, studies => studies, { name: 'timesOf', sections: S_TIMES });
const countAfter = (sorted, at) => { let lo = 0, hi = sorted.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] > at) hi = mid; else lo = mid + 1; } return sorted.length - lo; };
function afterOf(s, studies, at) {
  const t = timesOf(s, studies), later = t.decisions.filter(d => d.at > at), n = countAfter(t.values, at);
  const valueStudies = n ? t.studiesAfter(at) : [];
  return { studies: later.length, labels: later.map(d => d.label), values: n, valueStudies };
}
/**
 * What was written in the review's data after `at` (an ISO time: an output drawn outside the app, a table of a registered manuscript):
 * { studies, labels, values, text, changed }. The review's studies once per version of the open project (the Manuscript page asks for each
 * table and figure it names).
 */
export function writtenAfter(s, at, studies = reviewStudies(s).studies) {
  const after = afterOf(s, studies, String(at || ''));
  return { ...after, text: afterText(after), changed: Boolean(at) && (after.studies > 0 || after.values > 0) };
}

/** "3 inclusion decisions and 490 values written" (after an output was built), or ''. */
/**
 * What a stale cited output says changed since it was built: the writes after it (afterText), or, for a run stale by its inputs alone
 * (row 63: the data hash differs and no write is dated after it), that they differ. 30 Nov 2026: the page read "Data changed since the run:"
 * and nothing after the colon.
 */
export const staleText = x => x?.after?.text || (x?.kind === 'manuscript' ? 'the data it was built from was written again' : 'the values it reads differ from those it ran on');

export function afterText(after) {
  if (!after) return '';
  const n = (k, one, many) => `${k.toLocaleString('en')} ${k === 1 ? one : many}`;
  // a decision written again (a note added) counts too: it says what was written after, not that the study is new to the review
  const text = [after.studies ? `${n(after.studies, 'inclusion decision', 'inclusion decisions')}` : '', after.values ? `${n(after.values, 'value', 'values')}` : ''].filter(Boolean).join(' and ').replace(/(.)$/, '$1 written');
  return text && whose(after) ? `${text} (${whose(after)})` : text;
}
/** The studies the writes after a build touched, three named and the rest counted: "Gross 2011, NCT00079781", or ''. */
export function whose(after) {
  const names = [...new Set([...(after?.labels || []), ...(after?.valueStudies || [])])];
  if (!names.length) return '';
  return names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} and ${(names.length - 3).toLocaleString('en')} more`;
}
