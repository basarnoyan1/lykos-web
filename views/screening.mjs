// Screening: title/abstract, then full text, with keyboard decisions and reasons.
// Decisions are appended to a log and written at once (lib/screen.mjs). An
// exclusion needs a reason before it is recorded; a reset asks first. With
// dual screening on, each reviewer decides blind and conflicts are resolved
// in the inspector (plan E3, E5). Z takes back this session's last decision.
import { views_registry$REGISTRY as REGISTRY } from "../boot.mjs";
import { assessMany } from '../lib/helpers.mjs';
import { lib_dates$num as num, lib_dates$when as when, lib_dates$plural as plural } from "../boot.mjs";
import { estimateTokens, assessRecord } from '../lib/assist.mjs';
import { configured } from '../lib/ai.mjs';
import { SCREEN_ASSESS } from '../lib/prompts.mjs';
import { store$get as getStore, store$update as update, store$withSections as withSections, store$whenWhole as whenWhole, store$abstractsLoading as abstractsLoading, store$projectGeneration as projectGeneration } from "../boot.mjs";
import { lib_late_abstracts$whenReady as whenReady } from "../boot.mjs";
import { lib_html$esc as esc, lib_html$emptyState as emptyState, lib_html$abstractHtml as abstractHtml } from "../boot.mjs";
import { authorLine, studyCell, journalDisplay } from '../lib/bib.mjs';
import { filterPapers, whenTypingPauses } from '../lib/paper-search.mjs';
import { openStudy } from '../lib/study-navigation.mjs';
import { fetchAbstract } from '../lib/sources.mjs';
import { lib_dialog$confirmAsk as confirmAsk, lib_dialog$ask as ask } from "../boot.mjs";
import { lib_model_settings$settings as settings, lib_model_settings$modelFor as modelFor, lib_model_settings$secondScreenModel as secondScreenModel } from "../boot.mjs";
import { lib_anthropic$batchMode as batchMode } from "../boot.mjs";
import { proposeUnanimous } from '../lib/screen-unanimity.mjs';
import { lib_icons$icon as icon, lib_icons$withIcon as withIcon } from "../boot.mjs";
import { lib_ui_components$disclosure as disclosure, lib_ui_components$tableRegion as tableRegion, lib_ui_components$uiLink as uiLink } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiNotice as uiNotice, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow, lib_ui_actions$uiRowEnd as uiRowEnd, lib_ui_actions$inspectorActions as inspectorActions } from "../boot.mjs";
import { statusOf, pageSpec, disagreementStatus, amendedNotice, footSpec, resolveFootSpec, resolvedFootSpec, subPageSpec, VERDICT_ICON } from './screening-bars.mjs';
import { lib_screen$STAGES as STAGES, lib_screen$stageOf as stageOf, lib_screen$queue as queue, lib_screen$decide as decide, lib_screen$decideMany as decideMany, lib_screen$revert as revert, lib_screen$priorOf as priorOf, lib_screen$undo as undo, lib_screen$reset as reset, lib_screen$resolve as resolve, lib_screen$recordDecisions as recordDecisions, lib_screen$isDual as isDual, lib_screen$conflicts as conflicts, lib_screen$agreement as agreement, lib_screen$decisionAt as decisionAt, lib_screen$ownDecision as ownDecision, lib_screen$reopen as reopen, lib_screen$reviewersOf as reviewersOf } from "../boot.mjs";
import { logModel as screeningLog, decisionsCsv, logCsv } from '../lib/screening-export.mjs';
import { adjudicationItems } from '../lib/adjudication-queue.mjs';
import { lib_save$saveFile as saveFile } from "../boot.mjs";
import { screenMany, agreement as jevAgreement, isJev, reapply } from '../lib/jev.mjs';
import { lib_jobs$run as runJob, lib_jobs$running as running, lib_jobs$cancel as cancelJob } from "../boot.mjs";
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
// named views of the list (plan §3 C6, E1)
import { viewMenuItems, viewLabel } from '../lib/saved-views.mjs';
import { lib_paging$pageOf as pageOf, lib_paging$pager as pager, lib_paging$wirePager as wirePager, lib_paging$SUMMARY_PAGE_SIZE as SUMMARY_PAGE_SIZE } from "../boot.mjs";
import { pagedList, wirePagedList } from '../lib/paged-list.mjs';
import { termsOf, highlightPattern } from '../lib/screen-highlight.mjs';
import { labelList, labelsOf, labelNames, labelCounts, addLabel, setLabel, renameLabel, removeLabel } from '../lib/screen-labels.mjs';
import { lib_screen_assign$batchesOf as batchesOf, lib_screen_assign$checkSample as checkSample, lib_screen_assign$addBatches as addBatches, lib_screen_assign$reassign as reassign, lib_screen_assign$removeBatch as removeBatch, lib_screen_assign$drawSample as drawIds, lib_screen_assign$splitIds as splitIds, lib_screen_assign$unassigned as unassigned, lib_screen_assign$reviewerSummary as reviewerSummary, lib_screen_assign$batchProgress as batchProgress } from "../boot.mjs";
import { ensureRanking, rankOrder, scoreOf, ranking, rankingBusy, evaluateRanking, onRanked, MODELS } from '../lib/screen-rank-run.mjs';
let rankedUnsub = null;
let toTop = false;   // ranking just turned on: its first record opens when the ranking arrives
import { sinceLastInclude, kneeRule, remainingFromSample, extraOf, stopPrompt } from '../lib/screen-rank.mjs';
import { validationReport, storeValidation, storeRecallCheck, excludedPool } from '../lib/screen-validation.mjs';
import { importReviewerSheet } from './screening-sheets.mjs';
import { rescreenExcludedDialog, scenarioSweepScope, sweepRulesKey } from './screening-rescreen.mjs';
import { LANGUAGE_REASON, nonEnglishIds, languageName, languageCounts, sweepOf, sweepFlagged, clearSweep, dropSweepResult, reasonCode } from '../lib/screening-checks.mjs';
import { undoPoint, offerUndo } from '../lib/undo-removal.mjs';
import { SCREEN_CONFIDENCE, recommendationFor } from '../lib/screen-confidence.mjs';
import { screenRecommendation } from '../lib/screen-recommendation.mjs';
import { recordEligibility, eligibilityRecommendation } from '../lib/eligibility-review.mjs';
import { quotePageText } from '../lib/quotes.mjs';
import { excludedPdfMoves } from '../lib/excluded-pdfs.mjs';
import { filesFolder } from '../lib/open-folders.mjs';
import { lib_rules_key$criteriaAt as criteriaAt, lib_rules_key$criterionStage as criterionStage, lib_rules_key$rulesKey as rulesKey } from "../boot.mjs";
import { currentScenario, scenarioPicker } from '../lib/scenario-pick.mjs';
import { scenarioView, scenarioDecisions, MAIN_PROTOCOL } from '../lib/scenarios.mjs';
import { decideIn, decideManyIn, undoIn, restoreIn } from '../lib/scenario-screen.mjs';
// Verify (2 Nov 2026): the verification lists' queues, a mode of this page beside the two stages (views/screening-verify.mjs)
import * as V from './screening-verify.mjs';
import { lib_review_studies$liveVersion as liveVersion, lib_review_studies$perVersion as perVersion } from "../boot.mjs";
const verifying = () => V.isOn() && V.offered(get());

// ---- the protocol scenario shown (spec docs/superpowers/specs/2026-11-01-protocol-scenarios-design.md, Interface) -------------------
// With a scenario picked in the title bar the page reads the project as the scenario sees it (lib/scenarios.mjs scenarioView): its records,
// its criteria and its decisions, main's where it inherits them, so the queues hold only what it must decide. Its decisions go to its overlay
// through one writer chosen per render (lib/scenario-screen.mjs); main's through lib/screen.mjs as before. With none picked, `get` is the
// store's project itself. Dual screening, assignments, reviewer sheets, the decision log and the stage reset are main's only.
const shownId = s => currentScenario(s);
const shown = s => { const id = shownId(s); return id === MAIN_PROTOCOL ? s : scenarioView(s, id); };
const get = () => shown(getStore());
const writers = new Map();
/** Where this render's decisions go: main's (lib/screen.mjs) or the scenario's overlay (lib/scenario-screen.mjs), never both. */
function writer() {
  const id = shownId(getStore());
  if (id === MAIN_PROTOCOL) return { scenario: null, decide, decideMany, undo, revert, priorOf };
  if (!writers.has(id)) {
    const say = err => { (barRerender || shownCtx?.rerender)?.(String(err?.message || err)); };
    const own = (s, st, rid) => s.scenarioScreening?.[id]?.[st]?.[rid] || null;
    writers.set(id, { scenario: id,
      decide: (st, rid, d, { reason = '', by = '', via = '', note = '' } = {}) => decideIn(id, st, rid, d, { reason, by, via, note }).catch(say),
      decideMany: (st, list, o = {}) => decideManyIn(id, st, list, o).catch(say),
      undo: (st, rid, o = {}) => undoIn(id, st, rid, o).catch(say),
      // what the scenario's own entry was, to put back: none when it inherited (the raw project, not the view)
      priorOf: (_s, st, rid) => { const e = own(getStore(), st, rid); return e ? structuredClone(e) : null; },
      // the entry as it was, verbatim (its time, author and what it was made against), or none when the record inherited
      revert: (st, rid, prior, { by = '' } = {}) => (prior ? restoreIn(id, st, rid, prior, { by }) : undoIn(id, st, rid, { by })).catch(say) });
  }
  return writers.get(id);
}
// A scenario's model proposals are its own (Ruling 4: s.scenarioProposals[id][stage], read through the view), each stamped with the
// fingerprint of the rules it was made under; one made under other rules is neither marked, counted nor accepted. Main's are main's.
const stageRules = (s, at = stage) => criteriaAt(s.protocol?.criteria || [], at);
/** Where a stage's proposals are written: main's s.proposals, or the scenario's own. */
function propLane(st, at, sc) {
  if (!sc) { st.proposals = st.proposals || {}; st.proposals[at] = st.proposals[at] || {}; return st.proposals[at]; }
  return (((st.scenarioProposals ||= {})[sc] ||= {})[at] ||= {});
}
/** What a proposal written for `sc` carries beside its answer: the fingerprint of the rules it was made under (nothing for main). */
const stamp = (sc, rules) => {
  const key = rulesKey(rules);
  return { rulesSnapshot: key, ...(sc ? { fingerprint: key } : {}) };
};
/** The proposals the page counts at a stage: main's all; a scenario's only those made under its rules as they are now. */
function propsOf(s, at = stage) {
  const all = s.proposals?.[at] || {};
  if (!s.protocol?.scenario) return all;
  const key = rulesKey(stageRules(s, at));
  return Object.fromEntries(Object.entries(all).filter(([, pr]) => pr?.fingerprint === key));
}

/** A record's decision as the scenario holds it, in a few words: where an inherited decision comes from, or why it is asked again. */
function sourceWord(e) {
  if (!e) return '';
  if (e.stale) return (e.decision?.against ?? null) !== (e.was?.decision ?? null) ? 'Main decision changed' : `${reasonCode(e.decision?.reason) || 'Criterion'} removed`;
  if (e.source === 'main') return 'Main decision';
  if (e.source === 'scenario') return 'Scenario decision';
  const code = reasonCode(e.was?.reason);
  return { removed: `${code} removed`, changed: e.was?.decision === 'exclude' ? `${code} changed` : 'Criterion changed', uncited: 'Cites no criterion',
    added: 'Criterion added', new: "Found by this scenario's search" }[e.reask] || '';
}

export const usesDocument = true;
export const meta = { title: 'Screening', icon: 'screening' };
export const count = (...a) => REGISTRY.screening.count(...a);

const REASONS = ['Wrong population', 'Wrong intervention', 'Wrong comparator',
  'Wrong outcome', 'Wrong study design', 'Duplicate', 'Not retrievable'];   // the stock language reason follows these in the menu
const LOG_ROWS = 40;

const cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const reviewer = () => settings().reviewerInitials || settings().reviewerName || '';

// Keep the decision and its reason readable; an imported provenance note is
// supplementary material, not part of the verdict or the paper's heading.
/** "28 included, 420 excluded, 12 uncertain" ("817 to full text" at title and abstract, whose include is not an inclusion): what the stage's
 *  decisions came to, for the page that has nothing left to decide, in the words of the filter menu (decisionNames). */
/** When nothing is left to decide: each decision with its count, one row each, opening those records; then the disagreements, when the stage has two reviewers. */
function decidedCounts(s, pool) {
  const n = { include: 0, exclude: 0, uncertain: 0 }, names = decisionNames();
  for (const p of pool) { const d = decisionOf(s, p.id)?.decision; if (d in n) n[d]++; }
  const rows = [...['include', 'exclude', 'uncertain'].filter(k => n[k] || k !== 'uncertain').map(k => [k, names[k], n[k]]),
    ...(disagreementsOffered(s) ? [['disagreements', 'Disagreements', disagreementsOf(s).length]] : [])];
  return uiList({ id: 'scr-done-counts', label: 'Decisions', cols: ['n'], rows: rows.map(([k, label, c]) => uiRow({
    main: { html: c ? uiLink({ id: `scr-count-${k}`, label: cap(label), attrs: { 'data-scr-count': k } }) : `<span class="scr-count-name">${esc(cap(label))}</span>` },
    cells: [{ col: 'n', kind: 'text', ch: 8, html: `<span class="scr-count-n">${num(c)}</span>` }] })) });
}

/** A verdict as every place shows it: its icon in the verdict colour beside the neutral word. */
const verdictHtml = (v, word = cap(v), tag = 'span') => `<${tag} class="scr-verdict v-${esc(v)}">${VERDICT_ICON[v] ? icon(VERDICT_ICON[v], { size: 14 }) : ''}${esc(word)}</${tag}>`;

// The verdict, then one label column (Reason, Note) whose values line up under each other; a note that joins reviewers with " | " reads as one line each.
function decisionMarkup(decision) {
  if (!decision) return '';
  const via = decision.via === 'folder' ? 'imported' : decision.via ? `from a ${decision.via}` : '';
  const source = cap([decision.by, via].filter(Boolean).join(', '));
  const fact = (label, html) => `<span class="meta">${esc(label)}</span><span>${html}</span>`;
  const note = decision.note ? decision.note.split(/\s+\|\s+/).map(esc).join('<br>') : '';
  return `<div class="scr-record-decision">
    <div class="scr-decision-summary">${verdictHtml(decision.decision, cap(decision.decision), 'strong')}${source ? `<span class="meta">${esc(source)}</span>` : ''}</div>
    ${decision.reason || note ? `<div class="scr-decision-facts">${decision.reason ? fact('Reason', esc(decision.reason)) : ''}${note ? fact(decision.via === 'folder' ? 'Import note' : 'Note', note) : ''}</div>` : ''}
  </div>`;
}

/**
 * What an import carried in with a record from another screening: an independent assessment and the columns of the workbook it came
 * from that hold a decision. The labels are the data's own: nothing here names a reviewer, a tool or a project.
 */
function priorSection(review) {
  if (!review || typeof review !== 'object') return null;
  const ind = review.independent || {};
  const cols = Object.entries(review.workbook || {}).filter(([k, v]) => /decision/i.test(k) && String(v ?? '').trim());
  const rows = [
    ...(ind.verdict || ind.reason ? [uiRow({ main: { html: verdictHtml(String(ind.verdict || 'pending').toLowerCase(), cap(ind.verdict || 'Pending')), detail: [ind.reason, ind.basis].filter(Boolean).map(esc), wrap: true } })] : []),
    ...cols.map(([k, v]) => { const w = String(v).trim(), key = w.toLowerCase();
      return uiRow({ main: { html: VERDICT_ICON[key] ? verdictHtml(key, w) : esc(w), detail: [esc(k)], wrap: true } }); }),
  ];
  return rows.length ? { title: 'Prior assessments', meta: String(rows.length), html: critList('Prior assessments', rows, '') } : null;
}

let stage = 'ta';
let pick = null;
// A proposal batch is a job (lib/jobs.mjs): it runs on after the view is left,
// shows its progress in the status bar, and is stopped from either place.
const batchOf = st => running().find(j => j.kind === 'screen' && j.stage === st) || null;
export function selection() {
  // in Verify, the record of the item on screen (the shell's record card and the assistant read it), not the stage's
  if (verifying()) return V.currentRecord();
  // A record pressed is the record, found by id, as the page draws it (recordState): never the list's first row in its place, whatever the
  // list's view or filter leaves out (30 Nov 2026, Sham: a rejected record pressed opened Details on an included one). Outside the stage's
  // pool it is no record, as the page shows none.
  if (pick != null) return queue(get(), stage, reviewer()).pool.some(p => p.id === pick) ? pick : null;
  if (show === 'all' || show === 'decided' || show === 'disagreements') return rows(get())[0]?.id || null;
  const { open } = queue(get(), stage, reviewer());
  const todo = open.filter(p => !skipped.has(p.id));
  // no record chosen: the first the list shows, in its order (ranked, check sample first)
  return (show === 'open' ? rows(get()).find(p => !skipped.has(p.id)) : null)?.id || todo[0]?.id || null;
}
/** What the assistant is told about this view: the record on screen and the rules. */
export function assistContext() {
  const s = get(); const { open } = queue(s, stage, reviewer());
  const todo = open.filter(p => !skipped.has(p.id));
  const cur = (pick && (s.papers || []).find(p => p.id === pick)) || todo[0];
  const rules = criteriaAt(s.protocol?.criteria, stage);
  const prop = cur && queueFilter !== 'sample' ? propsOf(s)[cur.id] : null;
  const human = cur ? (stage === 'ft' ? s.fulltext?.[cur.id] : s.screening?.[cur.id]) : null;
  const byId = new Map(rules.map(c => [c.id, c]));
  return [`Screening, ${stageOf(stage).label}: ${open.length} outstanding${queueFilter ? `; list narrowed to ${queueFilter}` : ''}`,
    cur ? `Record on screen: ${cur.label} — ${cur.title}${cur.year ? ` (${cur.journalAbbr || cur.journal || ''} ${cur.year})` : ''}${cur.abstract ? `\nAbstract: ${cur.abstract.slice(0, 1400)}` : '\nNo abstract'}` : 'No record on screen',
    prop ? `AI recommendation: ${screenRecommendation(prop, rules, cur, stage).label}; criteria: ${(prop.criteria || []).map(c => `${c.id} ${c.met || 'unclear'}${byId.get(c.id)?.kind === 'exclude' ? ' (exclusion)' : ''}`).join(', ')}` : '',
    human ? `Reviewer decision: ${human.decision}${human.reason ? ` (${human.reason})` : ''}${human.by ? ` by ${human.by}` : ''}` : '',
    rules.length ? `Criteria: ${rules.map(c => `${c.id} ${c.text}`).join('; ')}` : ''].filter(Boolean).join('\n');
}             // a record chosen from the queue, else the first
/**
 * The record on screen for a decision, for model actions (lib/aid.mjs). The
 * stage goes with it, because a proposal is kept per stage.
 */
export function focus() {
  const s = get(), id = selection();
  const cur = (s.papers || []).find(p => p.id === id);
  return cur ? { kind: 'record', paperId: cur.id, label: cur.label, detail: stageOf(stage).label, stage, ...(s.protocol?.scenario ? { scenario: s.protocol.scenario } : {}) } : null;
}
const skipped = new Set();   // put aside this session, shown again next time
// This session's decisions, newest last, each with the decision it replaced,
// so Z (and Undo) can put the last one back and show its record again.
const taken = [];
const TAKEN_MAX = 200;

// The list's own filter (the funnel): by decision, exclusion reason and abstract.
let recFilter = { decision: '', reason: '', abstract: '', label: '', check: '', recommendation: '' };
const NO_FILTER = { decision: '', reason: '', abstract: '', label: '', check: '', recommendation: '' };
let filterBar = null;   // the filter bar, redrawn when the record filter changes
// Reasons that start with a criterion code ("C2: …") filter by the code; others by their text.
const reasonGroup = r => { const t = String(r || '').trim() || 'No reason'; const m = t.match(/^([A-Z]{1,3}\d{1,2}[a-z]?)\s*[:.–-]\s/); return m ? m[1] : t; };
const OTHER = 'Other reasons';
const isCoded = r => reasonGroup(r) !== (String(r || '').trim() || 'No reason');
// 31 Oct 2026: at title and abstract an include sends the record to full text; "Included" there read as included in the review.
// at full text a record with no decision there is waiting (sent from title and abstract): the word every page uses (lib/review-counts.mjs)
const decisionNames = () => ({ include: stage === 'ft' ? 'Included' : 'To full text', exclude: 'Excluded', uncertain: 'Uncertain', none: stage === 'ft' ? 'Waiting' : 'Not decided' });
/** The record filter as words, for the line under the filter bar. */
function recFilterParts() {
  return [recFilter.decision && `Decision: ${decisionNames()[recFilter.decision]}`,
    recFilter.reason && `Exclusion reason: ${recFilter.reason}`,
    recFilter.abstract && (recFilter.abstract === 'yes' ? 'Has abstract' : 'No abstract'),
    recFilter.label && `Label: ${recFilter.label === 'none' ? 'No label' : labelList(get()).find(l => l.id === recFilter.label)?.name || 'Removed label'}`,
    recFilter.recommendation && (SCREEN_CONFIDENCE[recFilter.recommendation] || 'AI needs review'),
    recFilter.check && `Check: ${CHECK_NAMES[recFilter.check]}`].filter(Boolean);
}
const direction = level => level.endsWith('include') ? 'include' : level.endsWith('exclude') ? 'exclude' : '';
function recommendation(s, paper, rules, proposal, at = stage) {
  const proposed = proposal ? screenRecommendation(proposal, rules, paper, at) : null;
  if (at !== 'ft' || s.protocol?.scenario || !s.eligibilityReview?.studies?.[paper.id]) return proposed;
  const checked = eligibilityRecommendation(s, paper.id);
  if (!checked) return proposed;
  const a = direction(checked.level), b = proposed && direction(proposed.level);
  return a && b && a !== b ? recommendationFor('unclear', ['The full-text checks and screening proposal disagree.', ...checked.reasons]) : checked;
}
const CHECK_NAMES = { language: 'Non-English', rescreen: 'Re-screen results' };
const recFilterActive = () => !!(recFilter.decision || recFilter.reason || recFilter.abstract || recFilter.label || recFilter.check || recFilter.recommendation);
function applyRecFilter(s, list) {
  if (!recFilterActive()) return list;
  const lang = recFilter.check === 'language' ? nonEnglishIds(list) : null;
  const swept = recFilter.check === 'rescreen' ? new Set(sweepFlagged(s, stage)) : null;
  const useRecommendation = queueFilter === 'sample' ? '' : recFilter.recommendation;
  const proposals = useRecommendation ? propsOf(s) : null, rules = useRecommendation ? rulesOf(s) : null;
  return list.filter(p => {
    if (useRecommendation) {
      const rec = recommendation(s, p, rules, proposals[p.id]);
      if (!rec || (useRecommendation === 'review' ? !rec.needsReview : rec.level !== useRecommendation)) return false;
    }
    if (lang && !lang.has(p.id)) return false;
    if (swept && !swept.has(p.id)) return false;
    const d = decisionOf(s, p.id);
    if (recFilter.decision === 'none' ? d : recFilter.decision && d?.decision !== recFilter.decision) return false;
    if (recFilter.reason && (d?.decision !== 'exclude' || (recFilter.reason === OTHER ? isCoded(d.reason) : reasonGroup(d.reason) !== recFilter.reason))) return false;
    if (recFilter.abstract === 'yes' && !String(p.abstract || '').trim()) return false;
    if (recFilter.abstract === 'no' && String(p.abstract || '').trim()) return false;
    if (recFilter.label) { const on = labelsOf(s, p.id, labelScope(s)); if (recFilter.label === 'none' ? on.length : !on.some(l => l.id === recFilter.label)) return false; }
    return true;
  });
}
let queueFilter = '';        // '', 'include', 'uncertain', 'exclude', or 'sample': what the queue is narrowed to
// A blind check of the model (plan E8): a stratified random sample of proposed
// records, drawn once per stage and kept until cleared, decided by hand; the
// Agreement panel then reads sensitivity and specificity off those decisions.
const SAMPLE_N = 20;
let sample = { stage: '', ids: null };
function drawSample(records, props, stage) {
  const by = { include: [], uncertain: [], exclude: [] };
  for (const p of records) { const v = props[p.id]?.verdict; if (v in by) by[v].push(p.id); }
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const ids = []; const share = Math.ceil(SAMPLE_N / 3);
  for (const k of ['include', 'uncertain', 'exclude']) ids.push(...shuffle(by[k]).slice(0, share));
  sample = { stage, ids: new Set(shuffle(ids).slice(0, SAMPLE_N)) };
}
// A proposal's answer to a rule, drawn from the registry in a cell of one width.
const MARK = { yes: 'check', no: 'close', unclear: 'dot' };
const markOf = met => MARK[met] ? icon(MARK[met], { size: 14 }) : '';

// ---- highlights (plan E2) ---------------------------------------------------
// Terms the review sets for inclusion and exclusion are marked in the title and
// abstract on screen, in the verdict colours; the reviewer can turn them off.
// A term ending in * matches any ending. Marking is done on the rendered text
// nodes, so nothing the record holds is ever parsed as markup.
const highlights = s => ({ include: [], exclude: [], off: false, ...(s.screeningHighlights || {}) });
function markTerms(roots, re) {
  if (!re) return 0;
  let n = 0;
  for (const root of roots) {
    if (!root) continue;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const text = node.nodeValue; re.lastIndex = 0;
      if (!re.test(text)) continue;
      re.lastIndex = 0;
      const frag = document.createDocumentFragment(); let at = 0, m;
      while ((m = re.exec(text))) {
        if (!m[0]) { re.lastIndex++; continue; }
        frag.append(text.slice(at, m.index));
        const mark = document.createElement('mark');
        mark.className = m[1] ? 'hl-in' : 'hl-ex'; mark.textContent = m[0];
        frag.append(mark); at = m.index + m[0].length; n++;
      }
      frag.append(text.slice(at));
      node.replaceWith(frag);
    }
  }
  return n;
}
// Matrix sort: a column key ('verdict' or a rule id) and a direction. Answers
// order yes, unclear, no, none. Recommendations follow the five displayed levels.
let mxSort = { key: '', dir: 1 };
const ANS_ORDER = { yes: 0, unclear: 1, no: 2 };
function mxSorted(rows, props, rules) {
  if (!mxSort.key) return rows;
  const recommendationOrder = Object.keys(SCREEN_CONFIDENCE);
  const rank = p => { const pr = props[p.id]; if (!pr) return 9;
    if (mxSort.key === 'verdict') return recommendationOrder.indexOf(screenRecommendation(pr, rules, p, stage).level);
    const a = (pr.criteria || []).find(c => c.id === mxSort.key); return a ? (ANS_ORDER[a.met] ?? 9) : 9; };
  // an unanswered record sinks to the bottom whichever way the column sorts
  return rows.map((p, i) => [rank(p), i, p]).sort((a, b) => (a[0] === 9) - (b[0] === 9) || (a[0] - b[0]) * mxSort.dir || a[1] - b[1]).map(x => x[2]);
}
// The sort mark holds its place whether or not the column is sorted, so sorting moves no header.
const sortMark = key => `<span class="mx-mark">${mxSort.key === key ? icon(mxSort.dir === 1 ? 'chevron-down' : 'chevron-up', { size: 12 }) : ''}</span>`;
const sortAria = key => mxSort.key === key ? (mxSort.dir === 1 ? 'ascending' : 'descending') : 'none';
function matrixTable(rows, rules, props, cur, limit, columns = rules) {
  return tableRegion({ label: 'Proposals by criterion', sticky: true, html: `<table>
    <thead><tr><th>Study</th><th class="mx-sort" data-sort="verdict" aria-sort="${sortAria('verdict')}">Proposal${sortMark('verdict')}</th>${columns.map(c => `<th class="mx mx-sort" data-sort="${esc(c.id)}" aria-sort="${sortAria(c.id)}" title="${esc(c.text)}">${esc(c.id)}${sortMark(c.id)}</th>`).join('')}</tr></thead><tbody>
    ${rows.slice(0, limit).map(p => { const pr = props[p.id]; const by = new Map((pr?.criteria || []).map(c => [c.id, c]));
      return `<tr data-pick="${esc(p.id)}"${cur && p.id === cur.id ? ' class="sel"' : ''}>
      <td class="scr-mx-study">${studyCell(p, { titleFirst: true })}</td>
      <td class="scr-q-prop d-${esc(pr?.verdict || '')}">${esc(pr ? screenRecommendation(pr, rules, p, stage).label : '')}</td>
      ${columns.map(c => { const a = by.get(c.id); return `<td class="mx m-${esc(a?.met || 'none')}" title="${esc(`${c.id} ${a ? cap(a.met) : ''}${a?.p != null ? ` ${a.p.toFixed(2)}` : ''}${a?.note ? `; ${a.note}` : ''}; ${c.text}`)}">${a ? markOf(a.met) : ''}</td>`; }).join('')}</tr>`; }).join('')}
    </tbody></table>` });
}
/** The matrix as CSV: one row per record, the verdict, then each rule's answer and probability. */
function matrixCsv(rows, rules, props) {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['Label', 'Title', 'Year', 'Proposal', 'p', 'Model', 'AI recommendation', ...rules.flatMap(c => [c.id, `${c.id} p`])];
  const lines = rows.map(p => { const pr = props[p.id]; const by = new Map((pr?.criteria || []).map(c => [c.id, c]));
    return [p.label, p.title, p.year, pr?.verdict || '', pr?.p ?? '', pr?.model || '', pr ? screenRecommendation(pr, rules, p, stage).label : '', ...rules.flatMap(c => { const a = by.get(c.id); return [a?.met || '', a?.p ?? '']; })].map(q).join(','); });
  return [head.map(q).join(','), ...lines].join('\n');
}
/** The Stop entry follows the job without repainting the whole view; the status bar carries the progress bar. */
function tick(st) {
  const j = batchOf(st); const b = document.querySelector('#assess-stop');
  if (!j || !b) return;
  b.textContent = `Stop proposals: ${j.done} of ${j.total}`;
}

// ---- list · detail · inspector ----------------------------------------------
// The list is the stage's records: those still to decide (skipped ones last),
// those decided, or all. A decided row carries its verdict in the verdict's
// colour; a model's proposal is shown in plain text, because it is not one.
// Records still to decide can be narrowed to one proposed verdict, or to a
// blind sample of the proposals (plan E8).
let show = 'open';           // 'open' | 'decided' | 'all'
// Find: the list's search row (title, author or year) is closed until the title bar's Find or ⌘F opens it, and stays open while it narrows the list
let findOpen = false, query = '';
let listRefresh = null;      // the list pane's refresh, for Find
const SHOW_LABEL = { open: 'To decide', decided: 'Decided', all: 'All', disagreements: 'Disagreements' };
/**
 * The records whose title, label, authors, year (or journal, DOI, PMID) hold every word of the search, case and accents ignored, over each
 * record's folded text kept between searches; the search runs once typing pauses (lib/paper-search.mjs, the Library's two pieces; Fable
 * review F12, 8 Nov 2026: every keystroke folded all 30,289 records again).
 */
const byText = list => (query.trim() ? filterPapers(list, query) : list);
let findTimer = null;   // made on first use: the view's tests run parts of this file in a vm with its imports as globals
const findLater = refresh => (findTimer ||= whenTypingPauses(run => run()))(refresh);
const decisionOf = (s, id) => isDual(s, stage) ? ownDecision(s, stage, id, reviewer()) : decisionAt(s, stage, id);
const rulesOf = s => { const criteria = s.protocol?.criteria || []; return criteriaAt(criteria, stage); };
// Under blind dual screening a reviewer sees and filters by their own labels (plan E3).
const labelScope = s => isDual(s, stage) ? reviewer() : '';

// ---- time on record (plan E8) -------------------------------------------------
// From the moment a record is shown to its decision, less any time the window
// was hidden, capped at ten minutes (a record left open over lunch is not ten
// minutes of reading). Stored with the decision in milliseconds.
const MS_CAP = 10 * 60 * 1000;
let onScreen = { id: null, stage: '', at: 0, hidden: 0, hiddenAt: 0 };
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
  if (document.hidden) onScreen.hiddenAt = performance.now();
  else if (onScreen.hiddenAt) { onScreen.hidden += performance.now() - onScreen.hiddenAt; onScreen.hiddenAt = 0; }
});
const timeOnRecord = () => Math.max(0, Math.min(MS_CAP, performance.now() - onScreen.at - onScreen.hidden - (onScreen.hiddenAt ? performance.now() - onScreen.hiddenAt : 0)));
const noteDrafts = new Map();   // record id -> a note typed and not yet decided with

// ---- ranking (plan E6) ------------------------------------------------------------
// "Most likely relevant first" orders the records still to decide by a model
// trained on this reviewer's decisions (lib/screen-rank-run.mjs). A random
// check sample, while it has records left, comes first whatever the order.
const rankCfg = s => ({ on: false, model: 'nb', useTerms: false, stopAfter: 0, ...(s.settings?.screeningRank || {}) });
/** The declared terms as extra features: the highlight terms, when the reviewer switched them on for ranking. */
const rankExtra = s => extraOf({ on: rankCfg(s).useTerms, ...highlights(s) });
const setRank = patch => update(st => { st.settings = { ...(st.settings || {}), screeningRank: { ...rankCfg(st), ...patch } }; return st; });
/** The stage's records, every reviewer's, and this reviewer's include/exclude decisions on them. */
function rankInput(s) {
  const pool = queue(s, stage).pool, labels = {};
  for (const p of pool) { const d = decisionOf(s, p.id); if (d?.decision === 'include') labels[p.id] = true; else if (d?.decision === 'exclude') labels[p.id] = false; }
  return { pool, labels };
}
const keepRanked = s => { const { pool, labels } = rankInput(s); ensureRanking(stage, pool, labels, { model: rankCfg(s).model, extra: rankExtra(s) }); };
function orderQueue(s, list) {
  let out = rankCfg(s).on ? rankOrder(stage, list) : list;
  const chk = s.protocol?.scenario ? null : checkSample(s, stage);   // the check sample is main's (its assignments)
  if (chk) { const ids = new Set(chk.ids); const first = out.filter(p => ids.has(p.id)); if (first.length) out = [...first, ...out.filter(p => !ids.has(p.id))]; }
  return out;
}
// The last ranking evaluation of a stage (plan E8): the inspector's Evaluation section, until another is run.
let evaluation = null;   // { stage, report, ms }
/** The stage's decisions replayed against the ranker (plan E8), in the worker; what it found is the inspector's Evaluation section. */
async function evaluate() {
  const say = msg => (barRerender || shownCtx?.rerender)?.(msg);
  const s = get(); const { pool, labels } = rankInput(s); const cfg = rankCfg(s), st0 = stage;
  const inc = Object.values(labels).filter(Boolean).length, n = Object.keys(labels).length;
  if (inc < 2 || n - inc < 2) { say('Too few decisions to evaluate: at least two includes and two excludes'); return; }
  let r = null;
  await runJob('rank', `Ranking evaluation (${n} decisions)`, async () => { r = await evaluateRanking(pool, labels, cfg.model, rankExtra(s)); return r?.report ? `${r.report.seeds} simulated reviews` : 'Not run'; }).catch(() => {});
  if (!r || r.error || !r.report) { say(`Evaluation did not run: ${r?.error || 'no worker in this window'}`); return; }
  evaluation = { stage: st0, report: r.report, ms: r.ms };
  shownCtx?.openDetails?.(); say('');
}
/** The Evaluation section: the evaluation's readings, each named for what it is. */
function evaluationSection() {
  const e = evaluation.report, ms = evaluation.ms, mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length, f = (x, d = 2) => Number(x).toFixed(d);
  const rows = [
    ['Decisions', `${e.records} (${e.includes} include)`],
    ['Simulated reviews', `${e.seeds}, one include and one exclude as the start, retrained every ${e.every}`],
    ['Screened to 95% recall', `${f(mean(e.work95), 0)} of ${e.screened} (range ${Math.min(...e.work95)}–${Math.max(...e.work95)}); in random order about ${Math.ceil(0.95 * e.screened)}`],
    ['WSS@95', `${f(mean(e.wss95))} (range ${f(Math.min(...e.wss95))}–${f(Math.max(...e.wss95))})`],
    ['Recall after 25%', f(mean([e.recall25]))],
    ...(e.atd ? [
      ['Average time to discovery', `${f(mean(e.atd))} of the records (random order about 0.50)`],
      ['Extra relevant found at 10%', `${f(mean(e.erf10))} more of the relevant records than random order`],
      ['Loss', `${f(mean(e.loss))} (0 best, 1 no better than random)`]] : []),
    ['Held-out AUC', `${f(mean(e.auc))} (5 folds, ${f(Math.min(...e.auc))}–${f(Math.max(...e.auc))})`],
    ['Time', ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`],
  ];
  return { title: 'Evaluation', meta: MODELS[e.model] || '', html: `<div class="scr-kv">${rows.map(([k, v]) => `<span>${esc(k)}</span><span>${esc(v)}</span>`).join('')}</div>` };
}

/** Opens the queue on these records only, at title and abstract (the living-review list of new records). */
/** Opens the screening on one of its two stages: 'ta' (title and abstract) or 'ft' (full text). */
export function showStage(k) { stage = k === 'ft' ? 'ft' : 'ta'; pick = null; }
export function focusRecords(ids) { stage = 'ta'; sample = { stage, ids: new Set(ids) }; queueFilter = 'sample'; recFilter.recommendation = ''; show = 'open'; pick = null; filterBar?.(); }

/** Arrival from Needs attention (lib/arrive.mjs), through the queue's own filters: the open queue, the uncertain decisions (the record
 * filter), or the new records (the living-review list). A person check (Overview, Extraction's Left) opens Verify on its list, `a.list`
 * or the first with checks left: Verify's own To check list, so nothing is narrowed and the notice can be dismissed (W13, finding 1).
 * Null puts back what was shown before, Verify included. */
let beforeArrive = null;
export function arrive(a) {
  if (!a) {
    if (beforeArrive) { ({ stage, show, queueFilter, sample, recFilter } = beforeArrive); V.setOn(beforeArrive.verify); }
    beforeArrive = null; pick = null; filterBar?.();
    return false;
  }
  if (a.kind === 'person-check') {
    const s = get(), id = V.offered(s) ? V.listToOpen(s, a.list) : '';
    if (!id) return false;
    beforeArrive = { stage, show, queueFilter, sample, recFilter, verify: V.isOn() };
    V.openList(id); pick = null; filterBar?.();
    return false;
  }
  if (!['unscreened', 'uncertain', 'new-records', 'fulltext-open', 'fulltext-waiting', 'fulltext-uncertain'].includes(a.kind)) return false;
  if (a.kind === 'new-records' && !a.ids?.length) return false;
  // the queue kinds are worked in a stage: Verify, if it was open, closes until the arrival ends
  beforeArrive = { stage, show, queueFilter, sample, recFilter, verify: V.isOn() }; V.setOn(false);
  if (a.kind === 'new-records') { focusRecords(a.ids); return true; }
  // the full-text kinds open the full-text stage on the set their count names (lib/review-counts.mjs): to decide, waiting, uncertain
  stage = a.kind.startsWith('fulltext-') ? 'ft' : 'ta'; queueFilter = ''; sample = { stage: '', ids: null }; pick = null;
  if (a.kind === 'uncertain' || a.kind === 'fulltext-uncertain') { show = 'all'; recFilter = { ...NO_FILTER, decision: 'uncertain' }; }
  else if (a.kind === 'fulltext-waiting') { show = 'open'; recFilter = { ...NO_FILTER, decision: 'none' }; }
  else { show = 'open'; recFilter = { ...NO_FILTER }; }
  filterBar?.();
  return true;
}
export const arrived = () => !!beforeArrive && (recFilter.decision === 'uncertain' || recFilter.decision === 'none' || show === 'open');

/** Open the exact checkpoint of a disagreement, without accepting a proposal or changing any decision: an independent
 * disagreement opens the conflict editor in the Disagreements view; another checkpoint keeps its reviewer decision. */
export function focusAdjudication(nextStage, paperId) {
  if (!['ta', 'ft'].includes(nextStage)) throw new Error('Choose title/abstract or full-text screening.');
  const s = get();
  if (!queue(s, nextStage).pool.some(p => p.id === paperId)) throw new Error('This record is no longer eligible for this screening stage.');
  const humanConflict = isDual(s, nextStage) && conflicts(s, nextStage, { resolved: true }).some(c => c.paper.id === paperId);
  if (!humanConflict && !queue(s, nextStage, reviewer()).pool.some(p => p.id === paperId)) throw new Error('This record is assigned to another reviewer. Switch reviewer before opening its checkpoint.');
  stage = nextStage; pick = paperId; show = humanConflict ? 'disagreements' : 'all'; sub = null;
  queueFilter = ''; sample = { stage: '', ids: null }; recFilter = { ...NO_FILTER };
  skipped.delete(paperId); toTop = false;
  filterBar?.();
  return { stage, paperId, mode: show };
}

// ---- disagreements (plan E5; the adjudication queue of lib/research-copilot.mjs) ----------------------------------------------
// A view of the list: every independent disagreement of the stage, open or resolved, and what else needs a second human look (a
// second review missing, criteria changed since the reviews), each with its reasons. Nothing here decides: an open conflict is
// resolved in the conflict editor, any other record on its own page.
/** The stage's disagreements in the order they want attention: open conflicts, the queue's other records, resolved conflicts. */
function disagreementsOf(s) {
  const all = isDual(s, stage) ? conflicts(s, stage, { resolved: true }) : [];
  const out = new Map(all.filter(c => !c.resolution).map(c => [c.paper.id, { paper: c.paper, conflict: c, reasons: [] }]));
  const byId = new Map((s.papers || []).map(p => [p.id, p])), human = new Set(all.map(c => c.paper.id)), rest = [];
  for (const item of adjudicationItems(s, stage)) {
    const had = out.get(item.paperId), paper = byId.get(item.paperId);
    if (had) had.reasons = item.reasons.filter(r => r !== 'Independent reviewers disagree');
    else if (paper && !human.has(paper.id)) rest.push({ paper, conflict: null, reasons: item.reasons });
  }
  return [...out.values(), ...rest, ...all.filter(c => c.resolution).map(c => ({ paper: c.paper, conflict: c, reasons: [] }))];
}
/** The Disagreements item of the list's switch: offered under dual screening, or while independent reviews of the stage are kept. */
const disagreementsOffered = s => isDual(s, stage) || Object.keys(s.dual?.[stage] || {}).length > 0;
/** The record the Disagreements view shows: the one chosen, else the first; its entry says whether it is a human conflict. */
function disagreementAt(s) {
  const list = disagreementsOf(s), ids = new Set(rows(s).map(p => p.id));
  return list.find(d => d.paper.id === pick && ids.has(pick)) || list.find(d => ids.has(d.paper.id)) || null;
}

/** The records still to decide, narrowed by the proposal filter. */
function narrowed(s, outstanding) {
  if (!queueFilter) return { todo: outstanding };
  const props = propsOf(s);
  if (queueFilter === 'sample') {
    if (!sample.ids || sample.stage !== stage) drawSample(outstanding, props, stage);
    return { todo: outstanding.filter(p => sample.ids.has(p.id)) };
  }
  // Views saved before the five-level recommendations used the underlying model verdict.
  return { todo: outstanding.filter(p => props[p.id]?.verdict === queueFilter) };
}

// The list's records and its rows are worked out once per version of the project and choice of what is listed, never per draw (owner, 2 Nov
// 2026: "never we should load all 30k papers at once anywhere"; every arrow key worked out 30,208 rows again, 0.3-0.5 s each). The key is
// everything listed() and list.items read besides the project: a change to any of it is another key. A project outside the store (a tool, a
// test) or one inside an update is worked out each time.
const objIds = new WeakMap();
let objNext = 0;
const objId = o => (o && typeof o === 'object' ? objIds.get(o) ?? (objIds.set(o, ++objNext), objNext) : String(o));
function listKey(s) {
  const raw = getStore(), v = liveVersion(raw);
  if (v == null) return null;
  return [v, objId(s), shownId(raw), stage, show, queueFilter, JSON.stringify(recFilter), query, [...skipped].join(','), objId(sample.ids), sample.stage,
    objId(ranking(stage)), JSON.stringify(rankCfg(s)), reviewer()].join('\u0001');
}
const kept = new Map();   // 'rows' | 'items' -> { key, out }
function keptBy(name, s, compute) {
  const key = listKey(s), hit = kept.get(name);
  if (key != null && hit?.key === key) return hit.out;
  const out = compute();
  if (key != null) kept.set(name, { key, out });
  return out;
}
function rows(s) { return keptBy('rows', s, () => byText(listed(s))); }
function listed(s) {
  if (show === 'disagreements') return applyRecFilter(s, disagreementsOf(s).map(d => d.paper));
  const { pool, open } = queue(s, stage, reviewer());
  const openIds = new Set(open.map(p => p.id));
  if (show === 'open') {
    const { todo } = narrowed(s, orderQueue(s, open.filter(p => !skipped.has(p.id))));
    return applyRecFilter(s, queueFilter ? todo : [...todo, ...open.filter(p => skipped.has(p.id))]);
  }
  return applyRecFilter(s, show === 'decided' ? pool.filter(p => !openIds.has(p.id)) : pool);
}

// The rules a proposal failed, surest first: a met exclusion or an unmet inclusion.
function reasonOf(pr, rules) {
  const ruleOf = id => rules.find(r => r.id === id);
  return (pr?.criteria || [])
    .filter(c => { const k = ruleOf(c.id)?.kind || 'include'; return (k === 'include' && c.met === 'no') || (k === 'exclude' && c.met === 'yes'); })
    .sort((a, b) => Math.abs((b.p ?? 0.5) - 0.5) - Math.abs((a.p ?? 0.5) - 0.5))
    .map(c => `${c.id}: ${ruleOf(c.id)?.text || ''}`);
}

/** A criterion in full, drawn under its row when the row is opened: what it says, what the model is asked, and its answer for the record on screen. */
function critDetail(s, id) {
  const c = (s.protocol?.criteria || []).find(x => x.id === id); if (!c) return '';
  const pr = pick && queueFilter !== 'sample' ? propsOf(s)[pick] : null;
  const a = (pr?.criteria || []).find(x => x.id === c.id);
  const j = (pr?.jev?.criteria || []).find(x => x.id === c.id);
  const rows = [['Criterion', c.text], ['Tested statement', c.question || ''], ['True when', c.yes || ''], ['False when', c.no || ''],
    ...(a ? [['Answer', `${a.met}${a.p != null ? `, ${a.p.toFixed(2)}` : j?.p != null ? `, ${j.p.toFixed(2)}` : ''}${pr?.model ? `, ${pr.model}` : ''}`], ['Quote', a.quote || ''], ['Note', a.note || '']] : [])].filter(([, v]) => v);
  return `<div class="scr-kv scr-crit-detail">${rows.map(([k, v]) => `<span>${esc(k)}</span><span>${esc(v)}</span>`).join('')}</div>`;
}

// ---- sub-pages: the decision log and the proposal matrix (DIALOGS #65) ------------------------------------------------------------
// Each is a page of its own with Back in the title bar (screening-bars.mjs subPageSpec): one table at the page's width, its first column
// held while the rest scrolls, paged before it is drawn (every record by every rule was 125,000 cells for 5,000 records, and a hidden
// row still costs its nodes). A row opens its record on the Screening page. The list pane is not drawn while a sub-page is open.
let sub = null;           // null | 'log' | 'matrix'
let logPage = 1, mxPage = 1;
const LOG_PAGE = 50, MX_PAGE = 100;
/** Leaving Screening closes a sub-page: the page comes back on its records. */
export function unmount() { sub = null; }
/** Opens a sub-page from the title bar: in a one-pane window it is the page shown, not the list. */
function openSub(kind) { sub = kind; logPage = 1; mxPage = 1; shownCtx?.openItem?.(); (barRerender || shownCtx?.rerender)?.(); }
/** The matrix's records: those the list shows that hold a proposal of the stage. */
function matrixModel(s) { const props = propsOf(s); return { props, rules: rulesOf(s), recs: rows(s).filter(p => props[p.id]) }; }
/** The decision log: this reviewer's decisions on records still in the library (the count in the title bar is the rows below it). */
const exportMatrix = () => { const s = get(), { props, rules, recs } = matrixModel(s); return saveFile(new Blob([matrixCsv(mxSorted(recs, props, rules), rules, props)], { type: 'text/csv' }), `screening-matrix-${stage}.csv`, 'text/csv'); };
const logModel = s => screeningLog(s, reviewer());
const exportLogItems = () => [
  { label: 'Decisions', run: () => saveFile(new Blob([decisionsCsv(get(), reviewer())], { type: 'text/csv' }), 'screening-decisions.csv', 'text/csv') },
  // every entry of the log: its earlier entries come after the first view (lib/late-abstracts.mjs whenReady); a read that failed says so
  { label: 'Log', run: async () => { try { await whenReady(); } catch (err) { (barRerender || shownCtx?.rerender)?.(err.message); return; } return saveFile(new Blob([logCsv(get(), reviewer())], { type: 'text/csv' }), 'screening-log.csv', 'text/csv'); } }];
/** Redraws a table and keeps the region where the reader had scrolled it. */
function redrawTable(el, sel, html) {
  const box = el.querySelector(sel), at = box.querySelector('.ui-table-region')?.scrollLeft || 0;
  box.innerHTML = html;
  const region = box.querySelector('.ui-table-region'); if (region) region.scrollLeft = at;
}
/** The sub-page in view, under its title bar. */
function renderSub(el, ctx) {
  menuActions = null; for (const k of Object.keys(recordActs)) delete recordActs[k];
  const s = get();
  const leave = patch => { sub = null; patch(); filterBar?.(); ctx.rerender(); };
  if (sub === 'log') {
    const { byId, scope, log } = logModel(s);
    const secs = ms => ms ? `${Math.round(ms / 1000)} s` : '';
    const note = d => [d.note, d.resolved ? [d.picked ? `Took ${d.picked}` : 'Resolved', d.why].filter(Boolean).join(': ') : ''].filter(Boolean).join('; ');
    const labelText = d => labelNames(s, d.id, scope).join(', ');
    // a column no decision fills is not drawn
    const COLS = [
      { h: 'Study', cell: (d, p) => `<td class="scr-log-title">${esc(p.title || p.label || 'Untitled')}<div class="study-title">${esc(p.label || '')}</div></td>` },
      { h: 'Stage', cell: d => `<td class="nw">${d.stage === 'ft' ? 'Full text' : 'Title'}</td>` },
      { h: 'Decision', cell: d => `<td class="nw d-${esc(d.decision)}">${esc(cap(d.decision))}</td>` },
      { h: 'Reason', cell: d => `<td class="scr-log-reason">${esc(d.reason || '')}</td>`, fill: d => d.reason },
      { h: 'Note', cell: d => `<td class="scr-log-note">${esc(note(d))}</td>`, fill: note },
      { h: 'Labels', cell: d => `<td>${esc(labelText(d))}</td>`, fill: labelText },
      { h: 'By', cell: d => `<td class="nw">${esc(d.by || '')}</td>`, fill: d => d.by },
      { h: 'When', cell: d => `<td class="nw meta">${esc(when(d.at))}</td>`, fill: d => when(d.at) },
      { h: 'Time', cell: d => `<td class="nw meta">${secs(d.ms)}</td>`, fill: d => d.ms },
    ].filter(c => !c.fill || log.some(c.fill));
    const draw = () => { const { items, page, pages } = pageOf(log, logPage, LOG_PAGE); logPage = page;
      const body = items.map(d => { const p = byId.get(d.id); return `<tr data-pick="${esc(p.id)}" data-stage="${esc(d.stage)}">${COLS.map(c => c.cell(d, p)).join('')}</tr>`; }).join('');
      return `${tableRegion({ label: 'Decisions', sticky: true, html: `<table><thead><tr>${COLS.map(c => `<th>${c.h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>` })}${pager({ id: 'scr-log-pager', page, pages, total: log.length, label: 'decisions', size: LOG_PAGE })}`; };
    el.innerHTML = `<div class="panel scr-sub" id="scr-sub" data-scr-sub="log"><div class="panel-body">${log.length ? `<div class="scr-log-wide">${draw()}</div>` : emptyState({ title: 'No decisions', size: 'inline' })}</div></div>`;
    const wire = () => {
      el.querySelectorAll('[data-pick]').forEach(r => r.onclick = () => leave(() => { show = 'all'; pick = r.dataset.pick; if (STAGES.some(x => x.id === r.dataset.stage)) stage = r.dataset.stage; }));
      wirePager(el, 'scr-log-pager', p => { logPage = p; redrawTable(el, '.scr-log-wide', draw()); wire(); });
    };
    wire();
    return;
  }
  const { props, rules, recs } = matrixModel(s);
  const cur = pick ? s.papers.find(p => p.id === pick) : null;
  let columnPage = 1;
  const draw = () => { const { items, page, pages } = pageOf(mxSorted(recs, props, rules), mxPage, MX_PAGE); mxPage = page;
    const columns = pageOf(rules, columnPage, SUMMARY_PAGE_SIZE);
    return `${matrixTable(items, rules, props, cur, items.length, columns.items)}${pager({ id: 'scr-mx-columns', ...columns, total: rules.length, label: 'criteria', size: SUMMARY_PAGE_SIZE })}${pager({ id: 'scr-mx-pager', page, pages, total: recs.length, label: 'records', size: MX_PAGE })}`; };
  el.innerHTML = `<div class="panel scr-sub" id="scr-sub" data-scr-sub="matrix"><div class="panel-body">${recs.length ? `<div class="scr-mx">${draw()}</div>` : emptyState({ title: 'No proposals in the list', size: 'inline' })}</div></div>`;
  const wire = () => {
    wirePager(el, 'scr-mx-columns', p => { columnPage = p; redrawTable(el, '.scr-mx', draw()); wire(); });
    wirePager(el, 'scr-mx-pager', p => { mxPage = p; redrawTable(el, '.scr-mx', draw()); wire(); });
    el.querySelectorAll('[data-pick]').forEach(r => r.onclick = () => leave(() => { pick = r.dataset.pick; }));
    el.querySelectorAll('[data-sort]').forEach(h => h.onclick = () => {
      mxSort = mxSort.key === h.dataset.sort ? { key: h.dataset.sort, dir: -mxSort.dir } : { key: h.dataset.sort, dir: 1 };
      mxPage = 1; redrawTable(el, '.scr-mx', draw()); wire();
    });
  };
  wire();
}

// The rules changed after the model answered: every verdict is derived again
// from the stored answers. Only proposals from the decision model qualify;
// a text-model note is kept as it was.
export async function reapplyRules() {
  const rules = rulesOf(get()), sc = writer().scenario;
  const all = Object.entries(get().proposals?.[stage] || {}).filter(([, pr]) => pr.tier === 'jev' || pr.jev);
  if (!all.length) return '';
  const ok = await confirmAsk(`Reapply the rules to ${all.length} ${all.length === 1 ? 'proposal' : 'proposals'}?`, { detail: 'From the stored answers, without a model call', confirm: 'Reapply' });
  if (!ok) return '';
  let changed = 0;
  update(st => {
    for (const [id, pr] of all) {
      const src = pr.jev || pr; const next = reapply(src, rules);
      const fresh = { ...src, ...next, verdict: next.verdict, p: next.p, eligible: next.eligible ?? src.eligible ?? null, criteria: next.criteria, tier: 'jev', at: new Date().toISOString() };
      delete fresh.jev;
      if (next.stale) { delete fresh.adjudication; delete fresh.screeningOutcome; fresh.triageNote = 'Criteria changed. Previous assessments need a new evidence review.'; }
      if (fresh.verdict !== pr.verdict) changed++;
      // a scenario's own proposals only (the view's lane), stamped with the rules they were reapplied under; main's untouched
      propLane(st, stage, sc)[id] = { ...fresh, ...(sc ? { fingerprint: rulesKey(rules) } : {}) };
    }
    return st;
  });
  return `${changed} ${changed === 1 ? 'verdict' : 'verdicts'} changed`;
}

// A preview contains only supported definite recommendations for records without a reviewer decision.
// Read the live queue again before committing, since a reviewer or agent may write while the dialog is open.
async function acceptDefinite({ sweep = false } = {}) {
  const w = writer(), at = stage, me = reviewer(), generation = projectGeneration();
  if (sweep && !w.scenario || isDual(get(), at) && !me) return '';
  const snapshot = () => {
    const s = get(), rules = stageRules(s, at), sw = sweep ? sweepOf(s, at) : null;
    if (sw && sw.fingerprint !== sweepRulesKey(getStore(), w.scenario, at)) return { stale: true };
    const entries = sweep ? sw?.results || {} : propsOf(s, at), picks = new Map();
    let held = 0;
    for (const paper of queue(s, at, me).open) {
      if (isDual(s, at) ? ownDecision(s, at, paper.id, me) : decisionAt(s, at, paper.id)) continue;
      const pr = entries[paper.id];
      if (!pr) { if (!sweep && s.proposals?.[at]?.[paper.id]) held++; continue; }
      const rec = screenRecommendation(pr, rules, paper, at);
      if (rec.needsReview || rec.level !== 'definitely-' + pr.verdict) { held++; continue; }
      const cited = pr.verdict === 'exclude' ? rules.find(rule => rec.criterionIds?.includes(String(rule.id))) : null;
      if (pr.verdict === 'exclude' && !cited) { held++; continue; }
      picks.set(paper.id, { id: paper.id, decision: pr.verdict, via: pr.model || sw?.model || 'AI recommendation',
        reason: cited ? cited.id + ': ' + (cited.text || cited.question) : '' });
    }
    return { picks, held, rules: rulesKey(rules) };
  };
  const initial = snapshot();
  if (initial.stale) return 'The re-screen was read under earlier criteria: run it again';
  const { picks, held } = initial, reasons = held ? plural(held, 'proposal') + ' left for individual review' : '';
  if (!picks.size) return reasons || 'No definite recommendations to accept';
  const inc = [...picks.values()].filter(d => d.decision === 'include').length;
  const ok = await confirmAsk(`Accept ${plural(picks.size, 'definite recommendation')}?`, {
    detail: [`${inc} include, ${picks.size - inc} exclude`, reasons].filter(Boolean).join('. '), confirm: 'Accept' });
  if (!ok) return '';
  if (projectGeneration() !== generation || stage !== at || writer().scenario !== w.scenario || reviewer() !== me) return 'Screening context changed. Preview again.';
  const latest = snapshot();
  if (latest.stale || latest.rules !== initial.rules || [...picks].some(([id, d]) => JSON.stringify(d) !== JSON.stringify(latest.picks.get(id)))) return 'Screening evidence or decisions changed. Preview again.';
  const done = await w.decideMany(at, [...picks.values()], { by: me });
  if (sweep && Array.isArray(done)) for (const id of picks.keys()) dropSweepResult(at, id, w.scenario);
  return reasons;
}
export const acceptProposals = () => acceptDefinite();

/** What the proposals offer: narrow the queue to one proposed verdict or a blind sample, and the commands over them. */
function proposalsMenu(anchor, refreshAll, e) {
  const narrow = v => () => {
    if (v === 'sample' && queueFilter === 'sample') sample = { stage: '', ids: null };   // again: a fresh draw
    queueFilter = v; recFilter = { ...recFilter, recommendation: '' }; show = 'open'; pick = null; refreshAll();
  };
  barMenu(anchor, e, [
    { label: 'All records', checked: !queueFilter && !recFilter.recommendation, run: narrow('') },
    { label: 'AI needs review', checked: recFilter.recommendation === 'review', run: () => {
      queueFilter = ''; recFilter = { ...recFilter, recommendation: 'review' }; show = 'open'; pick = null; refreshAll();
    } },
    { label: 'Blind sample', checked: queueFilter === 'sample', run: narrow('sample') },
    '-',
    { label: 'Matrix', icon: 'table', run: () => openSub('matrix') },
    { label: 'Reapply rules', run: async () => refreshAll(await reapplyRules()) },
    { label: 'Accept definite recommendations…', run: async () => refreshAll(await acceptProposals()) },
  ]);
}

/** Re-screen excluded: asks which rule to leave out, then runs the sweep as a job (views/screening-rescreen.mjs). */
function rescreen(redrawTools, refreshAll) {
  const s = get(), rules = rulesOf(s);
  const jevCfg = modelFor('decide'), textCfg = modelFor('screen');
  return rescreenExcludedDialog({ stage, stageLabel: stageOf(stage).label, rules, decisionOf: id => decisionOf(get(), id),
    jev: isJev(jevCfg) && configured(jevCfg) && rules.length ? jevCfg : null, text: configured(textCfg) ? textCfg : null, scenario: writer().scenario,
    onChange: msg => { redrawTools(); refreshAll(msg); } });
}

/** The filter menu's Decision counts at a stage, which add up to its records (app/test/review-counts-parity.test.mjs). */
export function decisionCounts(s, at = stage) {
  const { pool } = queue(s, at, reviewer()), dual = isDual(s, at), n = { any: pool.length, include: 0, exclude: 0, uncertain: 0, none: 0 };
  for (const p of pool) { const d = (dual ? ownDecision(s, at, p.id, reviewer()) : decisionAt(s, at, p.id))?.decision; n[d in n ? d : 'none']++; }
  return n;
}

/** The funnel: decision, exclusion reason, abstract and label narrow the list; the order is chosen here too. */
function filterMenu(anchor, redrawTools, refreshAll) {
  const s = get();
  const { pool } = queue(s, stage, reviewer());
  const decs = pool.map(p => decisionOf(s, p.id));
  const count = f => pool.filter((p, i) => f(p, decs[i])).length;
  const reasonCounts = new Map();
  for (const d of decs) if (d?.decision === 'exclude') { const g = reasonGroup(d.reason); reasonCounts.set(g, (reasonCounts.get(g) || 0) + 1); }
  let reasons = [...reasonCounts.keys()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  // With criterion codes, the codes are the choices and one-off wordings gather under Other reasons.
  const coded = reasons.filter(r => /^[A-Z]{1,3}\d{1,2}[a-z]?$/.test(r));
  if (coded.length) {
    const other = reasons.filter(r => !coded.includes(r)).reduce((n, r) => n + reasonCounts.get(r), 0);
    reasons = other ? [...coded, OTHER] : coded;
    if (other) reasonCounts.set(OTHER, other);
  }
  const set = patch => () => { recFilter = { ...recFilter, ...patch }; pick = null; refreshAll(); redrawTools(); };
  const item = (label, patch, on, n) => ({ label, meta: String(n), checked: on, run: set(patch) });
  const langN = languageCounts(pool, id => decisionOf(s, id)).flagged, sweep = sweepOf(s, stage);
  showMenu(anchor, [
    ...(queueFilter !== 'sample' && (Object.keys(propsOf(s)).length || stage === 'ft' && s.eligibilityReview?.studies) ? [
      { label: 'AI recommendation', submenu: [
        { label: 'All recommendations', checked: !recFilter.recommendation, run: set({ recommendation: '' }) },
        { label: 'Needs review', checked: recFilter.recommendation === 'review', run: set({ recommendation: 'review' }) }, '-',
        ...Object.entries(SCREEN_CONFIDENCE).map(([key, label]) => ({ label, checked: recFilter.recommendation === key, run: set({ recommendation: key }) }))] }, '-'] : []),
    { heading: 'Decision' },
    ...(() => { const n = decisionCounts(s); return [
      item('Any', { decision: '' }, !recFilter.decision, n.any),
      item(decisionNames().include, { decision: 'include' }, recFilter.decision === 'include', n.include),
      item('Excluded', { decision: 'exclude' }, recFilter.decision === 'exclude', n.exclude),
      item('Uncertain', { decision: 'uncertain' }, recFilter.decision === 'uncertain', n.uncertain),
      item(decisionNames().none, { decision: 'none' }, recFilter.decision === 'none', n.none)]; })(),
    ...(reasons.length ? ['-', { label: 'Exclusion reason', meta: recFilter.reason || '', submenu: [
      { label: 'Any reason', checked: !recFilter.reason, run: set({ reason: '' }) },
      ...reasons.map(r => ({ label: r, meta: String(reasonCounts.get(r)), checked: recFilter.reason === r, run: set({ reason: r, decision: '' }) }))] }] : []),
    '-', { heading: 'Abstract' },
    item('Any', { abstract: '' }, !recFilter.abstract, pool.length),
    // while the records' abstracts are still being read (store.mjs abstractsLoading) these counts are left blank, not given wrong
    item('Has abstract', { abstract: 'yes' }, recFilter.abstract === 'yes', abstractsLoading() ? '' : count(p => String(p.abstract || '').trim())),
    item('No abstract', { abstract: 'no' }, recFilter.abstract === 'no', abstractsLoading() ? '' : count(p => !String(p.abstract || '').trim())),
    ...(labelList(s).length ? ['-', { label: 'Label', meta: recFilter.label ? (recFilter.label === 'none' ? 'No label' : labelList(s).find(l => l.id === recFilter.label)?.name || '') : '', submenu: [
      { label: 'Any label', checked: !recFilter.label, run: set({ label: '' }) },
      ...labelList(s).map(l => ({ label: l.name, meta: String(count(p => labelsOf(s, p.id, labelScope(s)).some(x => x.id === l.id))), checked: recFilter.label === l.id, run: set({ label: l.id }) })),
      { label: 'No label', meta: String(count(p => !labelsOf(s, p.id, labelScope(s)).length)), checked: recFilter.label === 'none', run: set({ label: 'none' }) }] }] : []),
    '-', { heading: 'Checks' },
    item(LANGUAGE_REASON, { check: recFilter.check === 'language' ? '' : 'language' }, recFilter.check === 'language', langN),
    ...(sweep ? [item('Re-screen results', { check: recFilter.check === 'rescreen' ? '' : 'rescreen' }, recFilter.check === 'rescreen', sweepFlagged(s, stage).length)] : []),
    ...(sweep ? [{ label: 'Clear re-screen', run: () => { clearSweep(stage, writer().scenario); if (recFilter.check === 'rescreen') recFilter = { ...recFilter, check: '' }; pick = null; refreshAll(); redrawTools(); } }] : []),
    '-', { heading: 'Order' },
    { label: 'As listed', checked: !rankCfg(s).on, run: () => { setRank({ on: false }); refreshAll(); } },
    { label: 'Most likely relevant first', checked: rankCfg(s).on, run: () => { setRank({ on: true }); toTop = true; pick = ranking(stage) ? (rows(get())[0]?.id || null) : pick; if (ranking(stage)) toTop = false; refreshAll(); } },
    { label: 'Ranking model', meta: MODELS[rankCfg(s).model], submenu: Object.entries(MODELS).map(([k, name]) => ({ label: name, checked: rankCfg(s).model === k, run: () => { setRank({ model: k }); refreshAll(); } })) },
    { label: 'Rank with highlight terms', meta: highlights(s).include.length + highlights(s).exclude.length ? '' : 'No terms', checked: rankCfg(s).useTerms, run: () => { setRank({ useTerms: !rankCfg(s).useTerms }); refreshAll(); } },
    { label: 'Evaluate ranking', run: () => evaluate() },
    ...(recFilterActive() ? ['-', { label: 'Clear filter', icon: 'close', run: set({ ...NO_FILTER }) }] : []),
  ]);
}

/** What one draw of the list tools was drawn from: the tools are drawn again when a decision changes any of it. */
const toolsKey = s => [stage, show, recFilterActive(), isDual(s, stage), countsAt(s, stage).proposals, countsAt(s, stage).decisions,
  ...STAGES.map(st => queue(s, st.id, reviewer()).open.length)].join('|');
let toolsDrawn = '';
/** The list head says what it holds in place (it is drawn once per page): the title (which records) and whether the filter narrows. */
function syncHead() {
  const t = document.querySelector('#plist-title > span'); if (t) t.textContent = SHOW_LABEL[show] || 'To decide';
  const f = document.getElementById('scr-filter');
  if (f) { f.setAttribute('aria-pressed', String(recFilterActive())); f.title = recFilterActive() ? `Filter: ${recFilterParts().join(', ')}` : 'Filter'; }
  document.querySelectorAll('[id="page-find"]').forEach(x => x.setAttribute('aria-pressed', String(findOpen || !!query)));
}
function openFind() { findOpen = true; filterBar?.(); document.getElementById('scr-q')?.focus(); }
function closeFind() { const had = !!query; findOpen = false; query = ''; filterBar?.(); if (had) listRefresh?.(); }
/** ⌘F (app.mjs findInView): opens the list's search row and puts the caret in it; false on a sub-page or with no records. */
export function find() {
  if (sub || !get().papers?.length || !filterBar) return false;
  if (findOpen || query) document.getElementById('scr-q')?.focus(); else openFind();
  return true;
}

/** What a saved view of Screening holds: the stage, which records (To decide, Decided, All), the record filter, the search and the proposal narrowing. */
const screeningView = () => ({ stage, show, filter: { ...recFilter }, query, queue: queueFilter });
function applyScreeningView(v) {
  stage = v.stage === 'ft' ? 'ft' : 'ta'; show = SHOW_LABEL[v.show] ? v.show : 'open'; recFilter = { ...NO_FILTER, ...(v.filter || {}) };
  query = String(v.query || ''); queueFilter = ['include', 'uncertain', 'exclude'].includes(v.queue) ? v.queue : ''; pick = null; findOpen = true;
}
export const list = {
  noun: 'records',
  // the title says which records are listed and is the choice of them (To decide, Decided, All, Disagreements): a picker, the count beside it
  get title() { return verifying() ? V.listTitle() : SHOW_LABEL[show] || 'To decide'; },
  titleMenu(b, refresh) {
    if (verifying()) return V.titleMenu(b, refresh);
    const shows = [['open', 'To decide'], ['decided', 'Decided'], ['all', 'All'], ...(disagreementsOffered(get()) || show === 'disagreements' ? [['disagreements', 'Disagreements']] : [])];
    showMenu(b, shows.map(([k, l]) => ({ label: l, checked: k === show, checkType: 'radio', run: () => { show = k; pick = null; filterBar?.(); refresh(); } })), { align: 'start' });
  },
  get empty() { if (verifying()) return V.listEmpty(); return query.trim() ? 'No record matches the search' : recFilterActive() ? 'No record matches the filter' : show === 'open' ? (queueFilter ? 'Nothing proposed as that' : 'Nothing to decide') : show === 'decided' ? 'Nothing decided' : show === 'disagreements' ? 'No disagreements' : 'No records'; },
  // the head's one act: the filter (no row of tools under the head; the search row is Find's)
  acts(refresh) {
    return [{ id: 'scr-filter', label: 'Filter', icon: 'filter', iconOnly: true, menu: true, pressed: recFilterActive(), attrs: recFilterActive() ? { title: `Filter: ${recFilterParts().join(', ')}` } : undefined,
      run: b => (verifying() ? null : filterMenu(b, () => filterBar?.(), refresh)) }];
  },
  filters(el, refresh) {
    listRefresh = refresh;
    const draw = () => {
      if (!el.isConnected) return;
      syncHead();
      const open = findOpen || !!query, field = el.querySelector('#scr-q');
      if (open && field) return;   // typing: the field is never redrawn, so it keeps its caret
      el.innerHTML = open ? uiBar({ kind: 'tools', label: 'Find records', id: 'scr-find', filters: [{ type: 'search', id: 'scr-q', label: 'Find records by title, author or year', placeholder: 'Title, author or year', value: query }],
        actions: [{ picker: true, id: 'scr-views', label: 'View', icon: 'layers', role: 'quiet', value: viewLabel('screening', screeningView(), !!query || recFilterActive() || show !== 'open' || !!queueFilter), attrs: { 'aria-haspopup': 'menu' } }] }) : '';
      el.querySelector('#scr-views')?.addEventListener('click', e => showMenu(e.currentTarget, viewMenuItems('screening', { current: screeningView(), apply: v => { applyScreeningView(v); filterBar?.(); refresh(); shownCtx?.rerender?.(); },
        ask: (title, value) => ask(title, { value, placeholder: 'Name', confirm: 'Save' }), done: () => { filterBar?.(); } }), { align: 'end', minWidth: 200 }));
      const q = el.querySelector('#scr-q');
      if (!q) return;
      q.oninput = () => { query = q.value; pick = null; findLater(refresh); };
      q.onkeydown = e => { if (e.key === 'Escape' && !q.value) { e.preventDefault(); e.stopPropagation(); closeFind(); } };
    };
    toolsDrawn = toolsKey(get());
    filterBar = draw;
    draw();
  },
  items(raw) {
    if (verifying()) return V.items(raw, query);
    const s = shown(raw);
    return raw === getStore() ? keptBy('items', s, () => itemsOf(raw, s)) : itemsOf(raw, s);
  },
};
/** The list pane's items for the records listed: the title, the authors, the year and the record's decision or proposal. */
function itemsOf(raw, s) {
  const sc = shownId(raw), at = sc === MAIN_PROTOCOL ? null : scenarioDecisions(raw, sc);
  const props = propsOf(s);
  const rules = rulesOf(s);
  if (show === 'disagreements') {
    // the reason is the row's detail: the reviewers' verdicts for a conflict, the queue's reasons for any other record
    const byId = new Map(disagreementsOf(s).map(d => [d.paper.id, d]));
    return rows(s).map(p => { const { conflict: c, reasons } = byId.get(p.id);
      return { id: p.id, title: p.title || p.label, sub: [c ? c.decisions.map(d => cap(d.decision)).join(' vs ') : '', ...reasons].filter(Boolean).join('; ') || authorLine(p.authors), meta: p.year || '',
        mark: c ? (c.resolution ? `Resolved: ${cap(c.resolution.decision)}` : 'Conflict') : '', markTone: c?.resolution ? c.resolution.decision : '' }; });
  }
  if (rankCfg(s).on) keepRanked(s);
  const chk = at ? null : checkSample(s, stage);
  const ctx = { s, at, stage, props, rules, sample: queueFilter === 'sample', check: recFilter.check, inCheck: new Set(chk?.ids || []), skipped: new Set(skipped),
    sweeps: sweepOf(s, stage)?.results, dual: isDual(s, stage), by: reviewer() };
  return rows(s).map(p => new RecordItem(p, ctx));
}
/**
 * One record of the list pane. Its words are worked out when the pane draws its row (lib/listpane.mjs draws the rows in view), not for every
 * record when the list is made: at 30,208 records the authors and verdicts of all of them took a quarter of a second per list (2 Nov 2026).
 * Everything a row reads is fixed when the list is made (`ctx`), so a row worked out later says what it would have said then.
 */
class RecordItem {
  constructor(p, ctx) { this.id = p.id; this.p = p; this.ctx = ctx; this.meta = p.year || ''; }
  get title() { return this.p.title || this.p.label; }
  get sub() {
    const { ctx: c, p } = this;
    // with a scenario the detail says where a decision comes from ("Main decision") or why it is asked again ("E3 removed")
    return this._sub ??= [authorLine(p.authors), c.check === 'language' ? languageName(p) : '', c.at ? sourceWord(c.at(c.stage, p.id)) : ''].filter(Boolean).join('; ');
  }
  get decision() {
    const { ctx: c } = this;
    if (this._d === undefined) this._d = (c.dual ? ownDecision(c.s, c.stage, this.id, c.by) : decisionAt(c.s, c.stage, this.id)) || null;
    return this._d;
  }
  get mark() {
    if (this._mark !== undefined) return this._mark;
    const { ctx: c, p } = this, d = this.decision, pr = c.sample ? null : c.props[p.id], sw = c.sweeps?.[p.id];
    const advised = !d && !c.sample ? recommendation(c.s, p, c.rules, pr, c.stage) : null;
    return this._mark = d ? (!c.sample && sw && sw.verdict !== 'exclude' ? `${cap(d.decision)}, re-screen ${sw.verdict}` : cap(d.decision)) : !c.sample && c.at && sw ? `Re-screen ${sw.verdict}`
      : advised ? `AI: ${advised.label}` : c.inCheck.has(p.id) ? 'Check sample' : c.skipped.has(p.id) ? 'Skipped' : c.stage === 'ft' ? waitingMark(p) : '';
  }
  get markTone() { return this.decision ? this.decision.decision : ''; }
}
/** A record sent to full text with no decision there yet: whether its full text is here to read or still to be found (1 Nov 2026: the 208
 *  CENTRAL and ICTRP records waiting for their full texts had no word in the list). */
export const waitingMark = p => (p?.pdf || p?.pdfRel ? 'Full text to read' : 'Waiting for full text');
/** The record in the list, at the stage named ('ft' from a study's "Included at full text" in Details). */
export function focusPaper(id, at = 'ta') { stage = at === 'ft' ? 'ft' : 'ta'; pick = id; show = 'all'; sub = null; queueFilter = ''; sample = { stage: '', ids: null }; recFilter = { ...NO_FILTER }; skipped.delete(id); filterBar?.(); }
export function select(id) { if (verifying()) V.select(id); else pick = id; }
export function selected() { return verifying() ? V.selection() : pick; }

// ---- the title bar ------------------------------------------------------------------------------------------------------------
// The page's head is the title bar (screening-bars.mjs pageSpec). page() runs before render(): what both need is worked out by recordState.
// The record's own commands (Assess, Propose, Open) close over what render drew, so render hands them to the bar through `recordActs`.
let barRerender = null, shownCtx = null;
const recordActs = {};
/** What the page shows: the stage's pool and queue, the record on screen (none: an empty state) and which model tools it offers. */
function recordState(s, { guess = false } = {}) {
  const dual = isDual(s, stage), me = reviewer();
  const { pool, open } = queue(s, stage, me);
  const outstanding = open.filter(p => !skipped.has(p.id));
  // the title bar is drawn before the list pane chooses its first row in a wide window: it reads that row then, and render() corrects
  // what it did not draw (syncBar)
  const at = pick ?? (guess ? rows(s)[0]?.id : null);
  const cur = pool.find(p => p.id === at) || null;
  const rules = rulesOf(s);
  const jevCfg = modelFor('decide'); const jevOk = isJev(jevCfg) && configured(jevCfg) && rules.length > 0;
  const textOk = configured(modelFor('screen'));
  const batch = batchOf(stage);
  const anyModel = textOk || (isJev(jevCfg) && configured(jevCfg));
  // The model tools are not decisions: they are More entries. Record: assess it. Queue: propose for every record still to decide, or stop.
  const tools = !anyModel ? {} : { criteria: !rules.length, assess: rules.length > 0 && textOk, stop: !!batch,
    propose: !batch && (jevOk || textOk) && rules.length && outstanding.length > (textOk ? 1 : 0) ? `Propose for ${outstanding.length} records` : '', proposeModel: jevOk ? jevCfg.model : modelFor('screen').model };
  return { dual, me, pool, open, outstanding, cur, decided: pool.length - open.length, rules, jevCfg, jevOk, textOk, batch, tools, amended: countsAt(s, stage).amended };   // an amendment says so only while a decision it flagged waits for review
}
/** A menu opened from the title bar: under its button, or, from More (a click the bar forwards), at the bar's end. */
const barMenu = (btn, e, items) => (e?.isTrusted ? showMenu(btn, items) : showMenu(btn?.closest?.('.ui-bar') || document.querySelector('main > .topbar') || btn, items, { align: 'end', matchWidth: false }));

/** The stage picker's entries: [stage id, label, records to decide there] (lib/review-counts.mjs counts the same queue). */
export const stageMenu = (s = get()) => STAGES.map(x => [x.id, x.id === 'ta' ? 'Title & abstract' : x.label, queue(s, x.id, reviewer()).open.length]);
/** The title's menu: the two stages, and Verify when the project has verification lists. */
function stagePicker(a, repaint) {
  const s = get();
  showMenu(a, [...stageMenu(s).map(([id, label, n]) => ({ label, meta: String(n || ''), checked: !verifying() && id === stage, checkType: 'radio',
    run: () => { if (stage === id && !verifying()) return; V.setOn(false); stage = id; pick = null; queueFilter = ''; repaint(); } })),
    ...(V.offered(s) ? [{ label: 'Verify', checked: verifying(), checkType: 'radio', run: () => { V.setOn(true); repaint(); } }] : [])], { align: 'start', minWidth: 200 });
}

/**
 * A scenario's sweep answers as its decisions, after one confirmation: each include and exclude it proposes for a record still open in the
 * scenario (an exclusion with the rule it failed), through the scenario's writer (lib/scenario-screen.mjs decideManyIn); uncertain stays open.
 */
export const acceptSweep = () => acceptDefinite({ sweep: true });

/** The title bar: the stage (a picker), the status words and the record's commands; the page's commands in More. */
export function page(rerender) {
  barRerender = rerender;
  const s = get(), w = writer();
  if (!s.papers?.length) return { title: 'Screening', actions: [] };
  if (verifying() && !sub) return V.pageHead(msg => { filterBar?.(); rerender(msg); }, { stageMenu: a => stagePicker(a, () => { filterBar?.(); rerender(); }), go: k => shownCtx?.go(k) });
  // a sub-page (the decision log, the proposal matrix): Back, its name, its count and Export
  if (sub) return subPageSpec({ kind: sub, count: sub === 'log' ? logModel(s).log.length : matrixModel(s).recs.length },
    { back: () => { sub = null; filterBar?.(); rerender(); }, export: (btn, e) => (sub === 'log' ? barMenu(btn, e, exportLogItems()) : exportMatrix()) });
  const st = recordState(s, { guess: true }), dis = show === 'disagreements' ? disagreementsOf(s) : null;
  const decisions = countsAt(s, stage).decisions;
  const conflict = dis ? disagreementAt(s)?.conflict || null : null;   // the record shown is a human conflict: the conflict editor
  const repaint = () => { filterBar?.(); rerender(); };
  // the scenario picker (lib/scenario-pick.mjs), when the project has one: a choice opens the scenario's queue from its first record
  const picker = scenarioPicker(getStore(), () => { pick = null; queueFilter = ''; sample = { stage: '', ids: null }; skipped.clear(); repaint(); });
  const spec = pageSpec({
    stages: stageMenu(s).map(([id, label, n]) => [id, label, n || null]), stage,
    // main's alone: reviewer sheets, filing excluded PDFs, the decision log and the stage reset
    main: !w.scenario, acceptSweep: w.scenario && Object.keys(sweepOf(s, stage)?.results || {}).length > 0,
    status: dis ? disagreementStatus(dis.filter(d => !d.conflict?.resolution).length, dis.length) : statusOf({ decided: st.decided, total: st.pool.length, dual: st.dual, me: st.me, amended: st.amended }),
    undo: !conflict, canUndo: taken.length > 0, needInitials: !conflict && st.dual && !st.me,
    openLabel: (conflict?.paper || st.cur)?.pdf ? 'Open PDF' : 'Open record',
    tools: !conflict && st.cur ? st.tools : {},
    rescreen: w.scenario ? scenarioSweepScope(getStore(), w.scenario, stage).records.length > 0 : decisionsOf(s).some(d => d?.decision === 'exclude'), proposals: Object.keys(s.proposals?.[stage] || {}).length > 0,
    fileExcluded: w.scenario ? 0 : countsAt(s, stage).excludedPdfs, decisions: !w.scenario && decisions > 0, clearLabel: `Clear ${stageOf(stage).label.toLowerCase()} decisions`, finding: findOpen || !!query,
  }, {
    find: () => (findOpen || query ? closeFind() : openFind()),
    pick: a => stagePicker(a, repaint),
    'to-initials': () => shownCtx?.go('settings'),
    'undo-last': () => takeBackLast(),
    'open-doc': () => recordActs.open?.(),
    'assess-criteria': () => shownCtx?.go('protocol'),
    assess: btn => recordActs.assess?.(btn),
    'assess-stop': () => { const j = batchOf(stage); if (j) cancelJob(j.id); },
    'scr-propose': () => recordActs.propose?.(),
    'scr-file-excluded': () => fileExcludedPdfs(msg => rerender(msg)),
    'scr-import-sheet': async () => {
      const result = await importReviewerSheet({ me: { key: reviewer(), names: [settings().reviewerName, settings().reviewerInitials] }, done: repaint, say: msg => rerender(msg) });
      // the import's counts: the bar's message now, a notice over the record until dismissed; with conflicts, the list shows them
      if (result) { imported = result; if (result.conflicts) { show = 'disagreements'; pick = null; sub = null; } filterBar?.(); rerender(result.text); }
    },
    'scr-rescreen': () => rescreen(() => filterBar?.(), rerender),
    'scr-sweep-accept': async () => { const msg = await acceptSweep(); filterBar?.(); rerender(msg); },
    'scr-log': () => openSub('log'),
    'scr-proposals': (btn, e) => proposalsMenu(btn, rerender, e),
    'scr-clear': async () => {
      const n = Object.keys(get()[stageOf(stage).key] || {}).length;
      const ok = await confirmAsk(`Clear ${n} ${stageOf(stage).label.toLowerCase()} ${n === 1 ? 'decision' : 'decisions'}?`,
        { detail: stage === 'ta' ? 'Full-text decisions are cleared with them' : '', confirm: 'Clear', danger: true });
      if (!ok) return;
      reset(stage, { by: reviewer() }); pick = null; rerender();
    },
  });
  // the picker leads the title bar; with a scenario shown nothing is dual-screened, so Set initials is not among the acts
  return picker ? { ...spec, actions: [picker, ...spec.actions] } : spec;
}
/** The record's commands in the title bar answer for the record this render drew: with none drawn they wait, disabled, in their places. */
function syncBar() {
  for (const id of ['open-doc', 'assess', 'scr-propose']) { const b = document.getElementById(id); if (b) b.disabled = !recordActs[{ 'open-doc': 'open', assess: 'assess', 'scr-propose': 'propose' }[id]]; }
}
/** This reviewer's decisions on the stage's pool, for what the page's commands can do. */
/** A function kept per version (lib/review-studies.mjs perVersion), made on its first call: the module also runs alone, in a test's vm. */
const held = make => { let f = null; return (...a) => (f ||= make())(...a); };
const decisionsOf = s => stageDecisions(s, stage, reviewer());
const stageDecisions = held(() => perVersion((s, at, by) => queue(s, at, by).pool.map(p => (isDual(s, at) ? ownDecision(s, at, p.id, by) : decisionAt(s, at, p.id))), (at, by = '') => `${at}\n${by}`, { keep: 4 }));
/** What the title bar and the list's tools count of the project, once per version: decisions and proposals at a stage, whether an amendment
 *  waits for review and how many excluded PDFs are still to be filed (each a pass over every record). */
const countsAt = held(() => perVersion((s, at) => ({ decisions: Object.keys(s[stageOf(at).key] || {}).length, proposals: Object.keys(s.proposals?.[at] || {}).length,
  amended: s.protocol?.amendments?.length > 0 && ['screening', 'fulltext'].some(k => Object.values(s[k] || {}).some(d => d?.needsCriteriaReview)),
  excludedPdfs: excludedPdfMoves(s).length }), at => at, { keep: 2 }));
/** Undo, or Z on a record: the last decision this session is put back and its record shown. */
function takeBackLast() {
  if (!taken.length) return;
  const t = taken.pop();
  t.w.revert(t.stage, t.id, t.prior, { by: t.by });
  stage = t.stage; pick = t.id; skipped.delete(t.id);
  if (show === 'decided' && !t.prior) show = 'open';
  filterBar?.();
  (barRerender || shownCtx?.rerender)?.(); shownCtx?.refreshCounts?.();
}

// ---- the inspector ------------------------------------------------------------------------------------------------------------
// Criteria and proposals are rows that open a criterion in full, in place: a quiet first line (the rule, its kind or the model's answer)
// and the text under it; opened, the criterion's statements and the answer for the record on screen. The numbers read as words
// (Agreement, not agree); an answer is Yes, No or Unclear.
const KIND_NAME = { include: 'Inclusion', exclude: 'Exclusion', group: 'Group' };
// The rows opened in place, by list and rule ('elig:C1', 'prop:C1'), and the batches whose history is shown: kept here, because the
// inspector's sections are drawn again on every paint.
const critOpen = new Set(), batchOpen = new Set();
const critRow = (key, id, head, text, s = get()) => { const open = critOpen.has(key);
  return uiRow({ attrs: { 'data-crit-row': key },
    main: { html: `<button type="button" class="scr-crit-open" data-crit="${esc(key)}" aria-expanded="${open}">${esc(head)}</button>${open ? critDetail(s, id) : ''}`, detail: open ? [] : [esc(text)], wrap: true } }); };
/** A press on a criterion row (outside what it opened) opens or closes it; `redraw` draws its list again. */
const wireCrit = (el, redraw) => el.querySelectorAll('[data-crit-row]').forEach(r => r.onclick = e => {
  if (e.target.closest('.scr-crit-detail')) return;
  const k = r.dataset.critRow, button = r.querySelector('button[data-crit]'), restore = button === document.activeElement;
  if (!critOpen.delete(k)) critOpen.add(k); redraw();
  if (restore && !button.isConnected) document.querySelector('[data-crit="' + CSS.escape(k) + '"]')?.focus({ preventScroll: true });
});
const critList = (label, rows, empty) => uiList({ label, rows, empty: emptyState({ title: empty, size: 'inline' }) });
const num2 = x => Number.isFinite(Number(x)) ? Number(x).toFixed(2) : '';

/** The inspector's Details for the record on screen. */
export function inspect(ctx) {
  if (verifying()) return V.inspect(ctx);
  const s = get(); const cur = s.papers.find(p => p.id === pick);
  const rules = rulesOf(s);
  const redraw = () => (ctx.refreshDetails || ctx.rerender)();
  const protocolPage = pagedList('scr-inspector-criteria', rules, { label: 'criteria', size: SUMMARY_PAGE_SIZE });
  const secs = [{
    // the head in the list, the list flush (as Labels): Edit criteria beside the title, not a button of its own under the criteria
    html: `<div class="ui-flush">${uiList({ label: 'Eligibility criteria', headroom: true, head: secHead('scr-eligibility-acts', 'Eligibility', [{ id: 'scr-edit-criteria', label: 'Edit criteria', icon: 'criteria-edit' }]),
      rows: protocolPage.items.map(c => critRow(`elig:${c.id}`, c.id, [KIND_NAME[c.kind] || 'Inclusion', c.id, criterionStage(c) === 'ft' ? 'Full text' : ''].filter(Boolean).join(', '), c.text, s)), empty: emptyState({ title: 'No criteria', size: 'inline' }) })}${protocolPage.pager}</div>`,
    wire: el => {
      el.querySelector('#scr-edit-criteria').onclick = () => ctx.go('protocol');
      wireCrit(el, redraw);
      wirePagedList(el, 'scr-inspector-criteria', redraw);
    },
  }];
  const hl = highlights(s);
  secs.push({ title: 'Highlights', meta: hl.off ? 'Off' : String(hl.include.length + hl.exclude.length || ''),
    html: `<div class="scr-hl-form"><label class="field"><span>Include terms</span><input data-hl="include" value="${esc(hl.include.join(', '))}" placeholder="randomi*, cohort" aria-label="Include terms"></label>
      <label class="field"><span>Exclude terms</span><input data-hl="exclude" value="${esc(hl.exclude.join(', '))}" placeholder="animal*, cadaver*" aria-label="Exclude terms"></label>
      <label class="scr-hl-on"><input type="checkbox" data-hl-on${hl.off ? '' : ' checked'}><span>Show highlights</span></label></div>`,
    wire: el => {
      const save = patch => { update(st => { st.screeningHighlights = { ...highlights(st), ...patch }; return st; }); ctx.rerender(); };
      el.querySelectorAll('[data-hl]').forEach(i => i.onchange = () => save({ [i.dataset.hl]: termsOf(i.value) }));
      el.querySelector('[data-hl-on]').onchange = e => save({ off: !e.target.checked });
    } });
  const agree = jevAgreement(s, stage);
  if (agree.n) secs.push({ title: 'Agreement', meta: `n ${agree.n}`,
    html: `<div class="scr-kv"><span>Agreement</span><span>${(agree.agree / agree.n).toFixed(2)}</span>
      ${agree.sensitivity != null ? `<span>Sensitivity</span><span>${agree.sensitivity.toFixed(2)}</span>` : ''}
      ${agree.specificity != null ? `<span>Specificity</span><span>${agree.specificity.toFixed(2)}</span>` : ''}</div>` });
  if (evaluation?.stage === stage) secs.push(evaluationSection());
  if (!cur) return secs;
  const pr = queueFilter === 'sample' ? null : propsOf(s)[cur.id];
  if (pr) {
    const byId = new Map(rules.map(rule => [rule.id, rule]));
    const modelAnswers = new Map((pr.jev?.criteria || []).map(c => [c.id, c]));
    const answerPage = pagedList('scr-inspector-answers', pr.screeningVersion?.startsWith('abstract-screening-v') ? [] : pr.criteria || [], { label: 'answers', size: SUMMARY_PAGE_SIZE });
    const answers = answerPage.items.map(c => {
      const j = modelAnswers.get(c.id), r = byId.get(c.id), p = c.p != null ? num2(c.p) : j?.p != null ? num2(j.p) : '';
      return critRow(`prop:${c.id}`, c.id, [cap(c.met || 'unclear'), c.id, p].filter(Boolean).join(', '), c.note || c.quote || r?.text || '', s); });
    const rec = screenRecommendation(pr, rules, cur, stage);
    secs.unshift({ title: 'AI recommendation', meta: rec.label,
      html: `${reviewReasons(rec)}${pr.model ? `<p class="meta">${esc(pr.model)}</p>` : ''}${answers.length ? critList('Answers by criterion', answers, '') : ''}${answerPage.pager}`,
      wire: el => { wireCrit(el, redraw); wirePagedList(el, 'scr-inspector-answers', redraw); } });
  }
  if (queueFilter !== 'sample') { const el = eligibilitySection(s, cur, ctx); if (el) secs.push(el); }
  const hist = recordDecisions(s, cur.id, { by: isDual(s, stage) ? reviewer() : '' }), w = writer();
  // with a scenario: each decision says where it comes from, and only the scenario's own can be undone here (main's is main's)
  const at = w.scenario ? scenarioDecisions(getStore(), w.scenario) : null, src = d => (at ? at(d.stage, d.id) : null);
  const undoable = d => !at || src(d).source === 'scenario';
  const historyPage = pagedList('scr-record-decisions', hist, { label: 'decisions', size: SUMMARY_PAGE_SIZE });
  secs.push({ title: 'Decisions', meta: String(hist.length || ''),
    html: critList('Decisions on this record', historyPage.items.map((d, i) => uiRow({ attrs: { 'data-hist': i },
      main: { html: verdictHtml(d.decision), detail: [d.stage === 'ft' ? 'Full text' : 'Title', d.reason, d.by, d.via, at ? sourceWord(src(d)) : ''].filter(Boolean).map(esc), wrap: true },
      end: undoable(d) ? uiRowEnd({ more: { label: 'Decision actions', attrs: { 'data-undo': i } } }) : uiRowEnd({ reserve: true }) })), 'Not decided') + historyPage.pager,
    wire: el => { wirePagedList(el, 'scr-record-decisions', redraw); el.querySelectorAll('[data-undo]').forEach(b => b.onclick = () => showMenu(b, [{ label: 'Undo this decision', icon: 'undo', run: () => {
      const d = historyPage.items[+b.dataset.undo]; w.undo(d.stage, d.id, { by: reviewer() }); ctx.rerender(); ctx.refreshCounts(); } }])); } });
  // what the model was told when it made a decision here (lib/model-instructions.mjs): its brief, the models, recorded or reconstructed
  { const ins = V.instructionsSection(s, stage, cur.id); if (ins) secs.push(ins); }
  { const prior = priorSection(cur.screeningReview); if (prior) secs.push(prior); }
  secs.push(labelSection(s, cur, ctx));
  if (isDual(s, stage)) secs.push(conflictSection(s, ctx), assignmentSection(s, ctx));
  // the stopping rule's check sample and the validation record are main's (assignments and aiValidation)
  if (!w.scenario) { secs.push(stoppingSection(s, ctx, cur)); secs.push(validationSection(s, ctx)); }
  return secs;
}

// ---- full-text eligibility (lykos-eligibility attach, 28 Oct 2026) ---------------
// The reviewers' facts about the record's own patients, with their quotes, the threshold checks on the values they listed, and each rule's
// verdict applied by code (lib/eligibility-review.mjs recordEligibility). A rule every reviewer agrees on can be recorded as the full-text
// decision from its row's More; the decision goes through the same path as the page's own (decide), so it is logged and can be undone.
const ANSWER_WORD = { yes: 'Yes', no: 'No', unclear: 'Unclear' };
let elgFactsOpen = false;   // the Facts disclosure stays as the person left it while the inspector is drawn again (opening a fact redraws it)
const answersText = by => {
  const n = {}; for (const f of Object.values(by)) n[f.answer] = (n[f.answer] || 0) + 1;
  const keys = Object.keys(n);
  return keys.length === 1 ? ANSWER_WORD[keys[0]] || keys[0] : keys.map(k => `${ANSWER_WORD[k] || k} ${n[k]}`).join(', ');
};
// a quote from a page read by text recognition says so: "(p. 4, read by text recognition)" (tools/fulltext.mjs ocrPages)
const quoteText = q => { const p = quotePageText(q); return `"${q.text}"${p ? ` (${p})` : ''}${q.found === false ? ', not found in the text' : ''}`; };
function eligibilityFactRow(f) {
  const key = `elg:${f.id}`, open = critOpen.has(key);
  const head = `${f.id}: ${answersText(f.by)}${f.threshold && f.threshold.answer !== 'unclear' && f.threshold.answer !== f.agreed ? `; values say ${ANSWER_WORD[f.threshold.answer]}` : ''}`;
  const evidence = Object.entries(f.by).filter(([, x]) => x.why || x.quotes?.length)
    .map(([w, x]) => `<p><span class="meta">${esc(w)}, ${esc(ANSWER_WORD[x.answer] || x.answer)}</span><br>${esc(x.why || '')}${(x.quotes || []).map(q => `<br>${esc(quoteText(q))}`).join('')}</p>`);
  const values = f.threshold?.values?.length ? `<p class="meta">${esc(`Values: ${f.threshold.values.map(v => `${v.measure} ${v.value}${v.meets == null ? '' : v.meets ? ' (meets)' : ' (does not)'}`).join('; ')}${f.threshold.decides ? '. The values decide this fact.' : ''}`)}</p>` : '';
  return uiRow({ attrs: { 'data-crit-row': key },
    main: { html: `<button type="button" class="scr-crit-open" data-crit="${esc(key)}" aria-expanded="${open}">${esc(head)}</button>${open ? `<div class="scr-crit-detail">${evidence.join('')}${values}</div>` : ''}`, detail: open ? [] : [esc(f.text)], wrap: true } });
}
/**
 * The PDFs of the records excluded at full text moved into papers/Excluded/<reason>/ (lib/excluded-pdfs.mjs, as lykos-papers
 * file-excluded): each renamed in the folder, never over a file, and every reference to it follows (the change op move_file's rule).
 */
export async function fileExcludedPdfs(say) {
  const plan = excludedPdfMoves(get()), folder = filesFolder('');
  if (!plan.length) return;
  if (!folder?.can?.rename) { say('Open the project folder to move its files'); return; }
  if (!await confirmAsk(`File ${plural(plan.length, 'excluded PDF', 'excluded PDFs')}?`, { detail: 'Each goes to papers/Excluded/<reason>/, and its record follows.', confirm: 'Move' })) return;
  const { CHANGE_FILE_OPS } = await import('../lib/change-file.mjs');
  let moved = 0; const failed = [];
  for (const x of plan) {
    try {
      if (!(await folder.stat(x.from)).exists) { failed.push(`${x.from}: not in the folder`); continue; }
      if ((await folder.stat(x.to)).exists) { failed.push(`${x.to}: already there`); continue; }
      await folder.mkdir(x.to.slice(0, x.to.lastIndexOf('/')));
      // move_file walks every section the project holds: one left on disk (store.mjs need, plan §4.15) would keep the old path. Read
      // before the file moves, and nothing awaited between the move and the update.
      await whenWhole();
      await folder.rename(x.from, x.to);
      update(st => { try { CHANGE_FILE_OPS.move_file.does(st, { from: x.from, to: x.to }); } catch (err) { if (err?.notLoaded) throw err; /* else nothing named it */ } return st; });
      moved++;
    } catch (err) { failed.push(`${x.from}: ${err.message}`); }
  }
  say(`${plural(moved, 'PDF', 'PDFs')} filed under Excluded${failed.length ? `; not moved: ${failed.join('; ')}` : ''}`);
}

/** A rule every reviewer agreed on, recorded as the record's full-text decision (excluded with the rule's name as the reason). */
export function decideByRule(paperId, r) {
  const w = writer(), s = get(), e = recordEligibility(s, paperId), current = e?.rules.find(rule => rule.id === r.id);
  if (w.scenario) throw new Error('Review this scenario’s own criteria before deciding.');
  if (!current || current.agreed !== r.agreed || current.recommendation?.needsReview !== false) throw new Error('The rule needs review or the reviewers differ.');
  const me = reviewer(), dual = isDual(s, 'ft');
  if (dual && !me) throw new Error('Choose a reviewer first.');
  if (stage !== 'ft' || !queue(s, 'ft', me).open.some(p => p.id === paperId) || (dual ? ownDecision(s, 'ft', paperId, me) : decisionAt(s, 'ft', paperId))) throw new Error('Review the current full-text decision.');
  return w.decide('ft', paperId, current.agreed, { reason: current.agreed === 'exclude' ? current.name : '', by: reviewer(), via: 'eligibility review', note: current.id + ': every reviewer agreed' });
}
function eligibilitySection(s, cur, ctx) {
  const e = recordEligibility(s, cur.id);
  if (!e) return null;
  const canApply = stage === 'ft' && !writer().scenario && !decisionOf(s, cur.id) && (!isDual(s, 'ft') || reviewer());
  const rulePage = pagedList('scr-fulltext-rules', e.rules, { label: 'rules', size: SUMMARY_PAGE_SIZE });
  const factPage = pagedList('scr-fulltext-facts', e.facts, { label: 'facts', size: SUMMARY_PAGE_SIZE });
  const ruleRows = rulePage.items.map((r, i) => uiRow({
    main: { html: esc(r.recommendation.label), detail: [esc(r.name), ...r.recommendation.reasons.map(esc), ...(r.agreed ? [] : ['Reviewers differ']), ...(r.agreed ? [] : [esc(Object.entries(r.by).map(([w, v]) => `${w}: ${v}`).join('; '))])], wrap: true },
    end: canApply && !r.recommendation.needsReview ? uiRowEnd({ more: { label: `${r.name} actions`, attrs: { 'data-elg-rule': i } } }) : uiRowEnd({ reserve: true }) }));
  return { title: s.protocol?.scenario ? 'Main protocol full-text eligibility' : 'Full-text eligibility', meta: `${plural(e.reviewers.length, 'reviewer', 'reviewers')}${e.quotesOcr ? `, ${plural(e.quotesOcr, 'quote', 'quotes')} read by text recognition` : ''}`,
    html: `${critList('Verdicts by rule', ruleRows, 'No rules')}${rulePage.pager}${disclosure({ id: 'scr-elg-facts', title: 'Facts', count: e.facts.length, open: elgFactsOpen, body: critList('Facts about this study', factPage.items.map(eligibilityFactRow), 'No facts') + factPage.pager })}`,
    wire: el => {
      wireCrit(el, () => (ctx.refreshDetails || ctx.rerender)());
      const redraw = () => (ctx.refreshDetails || ctx.rerender)();
      wirePagedList(el, 'scr-fulltext-rules', redraw);
      wirePagedList(el, 'scr-fulltext-facts', redraw);
      const facts = el.querySelector('#scr-elg-facts');
      if (facts) facts.ontoggle = () => { elgFactsOpen = facts.open; };
      el.querySelectorAll('[data-elg-rule]').forEach(b => b.onclick = () => {
        const r = rulePage.items[+b.dataset.elgRule];
        showMenu(b, [{ label: r.agreed === 'include' ? 'Include at full text' : `Exclude at full text: ${r.name}`, icon: VERDICT_ICON[r.agreed], run: async () => {
          try { await decideByRule(cur.id, r); ctx.rerender(); ctx.refreshCounts?.(); }
          catch (err) { ctx.rerender(err.message); }
        } }]);
      });
    } };
}

// ---- validation (AI validation feature: lib/screen-validation.mjs) ---------------
// Model proposals against this project's own decisions: the confusion table, the
// figures read from it, lost evidence (relevant records the model proposed to
// exclude) and the random recall check of model-excluded records. Nothing is
// stored until "Record validation" is pressed.
function validationSection(s, ctx) {
  const r = validationReport(s, stage), m = r.metrics, c = r.confusion, l = r.lostEvidence, rc = r.recallCheck, e = rc?.estimate;
  const pc = x => x == null ? '–' : `${(x * 100).toFixed(1)}%`, d2 = x => x == null ? '–' : x.toFixed(2);
  const range = a => a ? `${pc(a[0])} to ${pc(a[1])}` : '';
  const pool = excludedPool(s, stage).length;
  const alt = r.alternative.lostEvidence;
  return {
    html: `${secHead('scr-validation-acts', r.n ? `Validation, n ${r.n}` : 'Validation', [
        { id: 'scr-recall', label: rc ? 'New recall sample' : 'Draw recall sample', disabled: !pool },
        ...(rc && e?.left ? [{ id: 'scr-recall-go', label: 'Screen sample' }] : []),
        { id: 'scr-record', label: 'Record validation', disabled: !(r.n || rc) }])}${r.n ? `<table class="scr-conf-table"><thead><tr><th></th><th>Person include</th><th>Person exclude</th></tr></thead><tbody>
        <tr><td>Model include</td><td>${c.tp}</td><td>${c.fp}</td></tr><tr><td>Model exclude</td><td>${c.fn}</td><td>${c.tn}</td></tr></tbody></table>
      <div class="scr-kv">
        <span>Lost evidence</span><span>${l.share == null ? '–' : `${l.lost} of ${l.relevant} relevant, ${pc(l.share)} (95% CI ${range(l.ci)})`}</span>
        ${c.modelUncertain ? `<span>If uncertain is exclude</span><span>${alt.share == null ? '–' : `${alt.lost} of ${alt.relevant}, ${pc(alt.share)} (95% CI ${range(alt.ci)})`}</span>` : ''}
        <span>Recall</span><span>${pc(m.recall)}</span><span>Specificity</span><span>${pc(m.specificity)}</span>
        <span>Precision</span><span>${pc(m.precision)}</span><span>Accuracy</span><span>${pc(m.accuracy)}</span>
        <span>F1</span><span>${d2(m.f1)}</span><span>Prevalence</span><span>${pc(m.prevalence)}</span>
        <span>MCC</span><span>${d2(m.mcc)}</span><span>Cohen's kappa</span><span>${d2(m.kappa)}</span><span>Gwet's AC1</span><span>${d2(m.ac1)}</span>
        ${c.modelUncertain ? `<span>Model uncertain</span><span>${c.modelUncertain}, read as include</span>` : ''}
        ${c.personUncertain ? `<span>Person uncertain</span><span>${c.personUncertain}, left out</span>` : ''}
      </div>` : emptyState({ title: 'No paired records', size: 'inline' })}
      <div class="scr-kv"><span>Recall check</span><span>${!rc ? `${pool} model-excluded, none drawn` : e?.left ? `${e.left} of ${rc.ids.length} to screen` : e?.share == null ? 'Nothing screened' : `${e.x} of ${e.n} relevant, ${pc(e.share)} (95% CI ${range(e.ci)}), about ${Math.round(e.implied)} of ${e.pool} model-excluded (${Math.floor(e.impliedCi[0])}–${Math.ceil(e.impliedCi[1])})`}</span></div>
`,
    wire: el => {
      el.querySelector('#scr-recall').onclick = async () => {
        const v = await ask(`Random sample of the ${pool} records the model proposed to exclude`, { value: String(Math.min(pool, 50)), confirm: 'Draw' });
        const n = Math.round(Number(v)); if (!(n > 0)) return;
        storeRecallCheck(stage, { n }); ctx.rerender();
      };
      const go = el.querySelector('#scr-recall-go');
      if (go) go.onclick = () => { const chk = get().aiValidation?.screening?.[stage]?.recallCheck; if (!chk) return;
        sample = { stage, ids: new Set(chk.ids) }; queueFilter = 'sample'; show = 'open'; pick = null; filterBar?.(); ctx.rerender(); };
      el.querySelector('#scr-record').onclick = () => { storeValidation(stage); ctx.rerender(); };
    } };
}

// A Details section's head is one row: its title with its commands beside it, quiet, folding into More when the pane is narrow, so no
// section ends in a button of its own (owner, 2026-10-22, on this pane: "did you improve this look"). The section then draws no shell title.
const secHead = (id, title, actions) => uiBar({ kind: 'head', label: title, id, lead: { title, level: 'h3' }, actions: actions.map(a => ({ role: 'quiet', ...a })) });

// ---- labels (plan E1) -------------------------------------------------------------
// The project's labels, each a checkbox for the record on screen, with its
// count; New label makes one and puts it on the record. Rename and Delete are
// in Manage. Under blind dual screening the checks are the reviewer's own.
function labelSection(s, cur, ctx) {
  const list = labelList(s), shown = pagedList('scr-labels', list, { label: 'labels', size: SUMMARY_PAGE_SIZE }), mine = new Set(labelsOf(s, cur.id, labelScope(s)).map(l => l.id)), n = labelCounts(s);
  return {
    // the head in the list, the list flush: its title and rows start on the section's edge, as the other sections' do
    html: `<div class="ui-flush">${uiList({ label: 'Labels', id: 'scr-labels', cols: [], windowed: true, head: secHead('scr-label-acts', 'Labels', [{ id: 'scr-label-new', label: 'New label', icon: 'plus' }, ...(list.length ? [{ id: 'scr-label-manage', label: 'Manage', menu: true }] : [])]), empty: emptyState({ title: 'No labels', size: 'inline' }), rows: shown.items.map(l => uiRow({
        check: { checked: mine.has(l.id), label: `Label: ${l.name}`, attrs: { 'data-label': l.id } }, main: { html: `<span class="scr-label-name">${esc(l.name)}</span>` },
        cells: [{ col: 'count', kind: 'text', ch: 4, html: String(n[l.id] || '') }] })) })}${shown.pager}</div>`,
    wire: el => {
      el.querySelectorAll('[data-label]').forEach(b => b.onchange = async () => { await setLabel(cur.id, b.dataset.label, b.checked, { by: reviewer() }); ctx.rerender(); });
      wirePagedList(el, 'scr-labels', () => (ctx.refreshDetails || ctx.rerender)());
      el.querySelector('#scr-label-new').onclick = async () => {
        const name = await ask('New label', { placeholder: 'Label', confirm: 'Add' });
        const l = name?.trim() ? addLabel(name, { by: reviewer() }) : null;
        if (l) { await setLabel(cur.id, l.id, true, { by: reviewer() }); ctx.rerender(); }
      };
      const m = el.querySelector('#scr-label-manage');
      if (m) m.onclick = () => showMenu(m, shown.items.map(l => ({ label: l.name, meta: String(n[l.id] || ''), submenu: [
        { label: 'Rename', run: async () => { const name = await ask('Rename label', { value: l.name, confirm: 'Rename' }); if (name?.trim()) { renameLabel(l.id, name, { by: reviewer() }); ctx.rerender(); } } },
        { label: 'Delete', run: async () => { const k = labelCounts(get())[l.id] || 0;
          const point = undoPoint(); removeLabel(l.id, { by: reviewer() }); if (recFilter.label === l.id) recFilter.label = ''; ctx.rerender();
          offerUndo(point, `Deleted ${l.name}${k ? `, taken off ${k} ${k === 1 ? 'record' : 'records'}` : ''}`, () => ctx.rerender()); } }] })));
    } };
}

// ---- conflicts (plan E5) ----------------------------------------------------------
function conflictSection(s, ctx) {
  const all = conflicts(s, stage, { resolved: true }), open = all.filter(c => !c.resolution).length, kap = agreement(s, stage);
  return { title: 'Conflicts', meta: String(open || ''),
    html: `<div class="scr-kv"><span>Open</span><span>${open}</span><span>Resolved</span><span>${all.length - open}</span>${kap.n ? `<span>Agreement, all records</span><span>κ ${kap.kappa.toFixed(2)} (n ${kap.n})</span>` : ''}</div>
      ${all.length ? inspectorActions({ label: 'Conflict actions', id: 'scr-conflict-acts', actions: [{ id: 'scr-show-conflicts', label: show === 'disagreements' ? 'Showing disagreements' : 'Show disagreements', disabled: show === 'disagreements' }] }) : ''}`,
    wire: el => { const b = el.querySelector('#scr-show-conflicts'); if (b) b.onclick = () => { show = 'disagreements'; pick = null; filterBar?.(); ctx.rerender(); }; } };
}

// ---- assignments (plan E4) --------------------------------------------------------
const pct = (a, b) => b ? `${a} of ${b}` : '0';
function assignmentSection(s, ctx) {
  const bs = batchesOf(s, stage).filter(b => b.kind !== 'check');
  const people = reviewerSummary(s, stage);
  const pool = queue(s, stage).pool.map(p => p.id), left = unassigned(s, stage, pool).length;
  const kindName = { calibration: 'Calibration', split: 'Split', manual: 'Batch' };
  return { title: 'Assignments', meta: bs.length ? String(bs.length) : '',
    html: `${people.length ? `<div class="scr-kv">${people.map(r => `<span>${esc(r.reviewer)}</span><span>${pct(r.decided, r.assigned)}${r.agreement.filter(a => a.n).map(a => `; κ ${a.kappa.toFixed(2)} with ${esc(a.with)} (n ${a.n})`).join('')}</span>`).join('')}</div>` : ''}
      ${bs.length ? uiList({ label: 'Batches', id: 'scr-batches', rows: pagedList('scr-batches', bs, { label: 'batches' }).items.map(b => uiRow({ attrs: { 'data-batch-row': b.id },
          main: { html: `<span class="scr-batch-name">${esc(b.name)}</span>${batchOpen.has(b.id) && b.history?.length ? `<div class="scr-kv scr-batch-history">${b.history.map(h => `<span>${esc(when(h.at))}</span><span>${esc(`${h.from} → ${h.to}${h.by ? ` by ${h.by}` : ''}`)}</span>`).join('')}</div>` : ''}`, wrap: true,
            detail: [b.name.startsWith(kindName[b.kind] || 'Batch') ? '' : kindName[b.kind] || 'Batch', ...batchProgress(s, b).map(r => `${r.reviewer} ${r.state}, ${r.decided} of ${r.assigned}`)].filter(Boolean) },
          end: uiRowEnd({ more: { label: `Actions for ${b.name}`, attrs: { 'data-batch': b.id } } }) })) }) + pagedList('scr-batches', bs, { label: 'batches' }).pager
        : emptyState({ title: 'No batches', size: 'inline' })}
      ${inspectorActions({ label: 'Assignment actions', id: 'scr-assign-acts', actions: [{ id: 'scr-calib', label: 'Calibration batch', menu: true }, { id: 'scr-split', label: `Split ${left} unassigned`, disabled: !left }] })}`,
    wire: el => {
      wirePagedList(el, 'scr-batches', () => (ctx.refreshDetails || ctx.rerender)());
      const me = reviewer();
      const who = async title => { const known = [...new Set([...reviewersOf(get(), stage), ...batchesOf(get()).flatMap(b => b.reviewers), me].filter(Boolean))];
        const v = await ask(title, { value: known.join(', '), placeholder: 'Initials, comma separated', confirm: 'Next' });
        return v == null ? null : [...new Set(v.split(/[,;\s]+/).map(x => x.trim()).filter(Boolean))]; };
      const calib = async strat => {
        const free = unassigned(get(), stage, queue(get(), stage).pool.map(p => p.id));
        if (!free.length) return;
        const nRaw = await ask('Calibration batch size', { value: String(Math.min(30, free.length)), placeholder: '20–50', confirm: 'Next' });
        const n = Math.round(Number(nRaw)); if (!(n > 0)) return;
        const people = await who('Reviewers of the calibration batch'); if (!people?.length) return;
        const seed = Math.floor(Math.random() * 2 ** 31);
        const byId = new Map(get().papers.map(p => [p.id, p]));
        const ids = drawIds(free, n, { seed, strataOf: strat ? id => String(byId.get(id)?.database || byId.get(id)?.source || '') : null });
        addBatches([{ name: `Calibration (${ids.length})`, kind: 'calibration', stage, ids, reviewers: people, seed, ...(strat ? { strata: 'source' } : {}) }], { by: me });
        ctx.rerender(); ctx.refreshCounts();
      };
      const cb = el.querySelector('#scr-calib');
      cb.onclick = () => showMenu(cb, [{ label: 'Random', run: () => calib(false) }, { label: 'Stratified by source', run: () => calib(true) }]);
      el.querySelector('#scr-split').onclick = async () => {
        const free = unassigned(get(), stage, queue(get(), stage).pool.map(p => p.id));
        const people = await who(`Split ${free.length} records between`); if (!people?.length) return;
        const ov = await ask('Also screened by a second reviewer, %', { value: '0', placeholder: '0–100', confirm: 'Split' });
        if (ov == null) return;
        const overlap = Math.max(0, Math.min(100, Number(ov) || 0)) / 100, seed = Math.floor(Math.random() * 2 ** 31);
        addBatches(splitIds(free, people, { seed, overlap }).map(x => ({ name: `${x.reviewer} (${x.ids.length})`, kind: 'split', stage, ids: x.ids, reviewers: [x.reviewer], seed })), { by: me });
        ctx.rerender(); ctx.refreshCounts();
      };
      el.querySelectorAll('[data-batch]').forEach(b => b.onclick = () => {
        const batch = batchesOf(get()).find(x => x.id === b.dataset.batch); if (!batch) return;
        showMenu(b, [
          ...batch.reviewers.map(r => ({ label: `Reassign ${r}`, run: async () => { const to = await ask(`Reassign ${r}'s records to`, { placeholder: 'Initials', confirm: 'Reassign' }); if (to?.trim()) { reassign(batch.id, r, to.trim(), { by: me }); ctx.rerender(); ctx.refreshCounts(); } } })),
          ...(batch.history?.length ? [{ label: batchOpen.has(batch.id) ? 'Hide history' : 'History', run: () => { if (!batchOpen.delete(batch.id)) batchOpen.add(batch.id); (ctx.refreshDetails || ctx.rerender)(); } }] : []),
          '-', { label: 'Remove batch', run: async () => { const point = undoPoint(); removeBatch(batch.id, { by: me }); ctx.rerender(); ctx.refreshCounts();
            offerUndo(point, `Removed ${batch.name}`, () => { ctx.rerender(); ctx.refreshCounts(); }); } }]);
      });
    } };
}

// ---- stopping (plan E8) ----------------------------------------------------------
// Three readings, each named for what it is: records decided since the last
// include; the knee rule (Cormack and Grossman 2016) on the order records were
// decided in; and relevant records left, estimated from a random check sample
// of the records still to screen with a Wilson 95% interval.
// the stage's decisions in the order they were made (1 an include) and the median time on a record: once per version, not per record shown
const stopFacts = held(() => perVersion((s, at, by) => {
  const dOf = id => (isDual(s, at) ? ownDecision(s, at, id, by) : decisionAt(s, at, id));
  const ds = queue(s, at).pool.map(p => dOf(p.id));
  const seq = ds.filter(d => d && d.decision !== 'uncertain').sort((a, b) => String(a.at || '').localeCompare(String(b.at || ''))).map(d => d.decision === 'include' ? 1 : 0);
  const times = ds.map(d => d?.ms).filter(Boolean).sort((a, b) => a - b);
  return { seq, median: times.length ? times[Math.floor(times.length / 2)] : 0, timed: times.length };
}, (at, by = '') => `${at}\n${by}`, { keep: 4 }));
function stoppingSection(s, ctx, cur) {
  const pool = queue(s, stage).pool;
  const { seq, median, timed } = stopFacts(s, stage, reviewer());
  const chk = checkSample(s, stage);
  let est = null, chkLeft = 0;
  if (chk) {
    const ds = chk.ids.map(id => decisionOf(s, id)).filter(d => d && d.decision !== 'uncertain');
    chkLeft = chk.ids.length - ds.length;
    const inCheck = new Set(chk.ids);
    const since = pool.filter(p => !inCheck.has(p.id) && decisionOf(s, p.id)?.decision === 'include' && String(decisionOf(s, p.id).at || '') > chk.at).length;
    if (!chkLeft) est = remainingFromSample({ k: ds.length, x: ds.filter(d => d.decision === 'include').length, pool: chk.pool ?? pool.length, foundSince: since });
  }
  const knee = kneeRule(seq), r = ranking(stage);
  const stop = stopPrompt(seq, rankCfg(s).stopAfter);
  const open = queue(s, stage, reviewer()).open.length;
  // where the record on screen stands: in the check sample, and its place in the ranking (the head used to carry both)
  const openIds = new Set(queue(s, stage, reviewer()).open.map(p => p.id)), rk = rankCfg(s).on && show === 'open' ? r : null;
  const order = rk ? rk.order.filter(id => openIds.has(id)) : [], rankPos = cur ? order.indexOf(cur.id) + 1 : 0, score = rk && cur ? scoreOf(stage, cur.id) : null;
  const here = [cur && chk?.ids.includes(cur.id) && !decisionOf(s, cur.id) ? 'In the check sample' : '', rankPos && score != null ? `Rank ${rankPos} of ${order.length}, score ${score.toFixed(3)}` : ''].filter(Boolean).join('; ');
  return {
    html: `${secHead('scr-stopping-acts', 'Stopping', [{ id: 'scr-check', label: chk ? 'New check sample' : 'Draw check sample', disabled: !open }])}<div class="scr-kv">
      ${here ? `<span>This record</span><span>${esc(here)}</span>` : ''}
      <span>Since last include</span><span>${seq.length ? sinceLastInclude(seq) : 'No decisions'}</span>
      <span>Prompt after</span><span><input inputmode="numeric" class="w-num" data-stop-after value="${rankCfg(s).stopAfter || ''}" placeholder="Off" aria-label="Records in a row without an include"> in a row</span>
      ${stop?.reached ? `<span>Review prompt</span><span>${stop.run} in a row, past ${stop.threshold}</span>` : ''}
      <span>Knee rule</span><span>${knee.ratio == null ? 'No includes yet' : `${knee.met ? 'Met' : 'Not met'}; slope ratio ${knee.ratio.toFixed(1)}, needs ${knee.needed} after 150 screened (${knee.screened}); assumes ranked order`}</span>
      <span>Check sample</span><span>${!chk ? 'None drawn' : chkLeft ? `${chkLeft} of ${chk.ids.length} to screen` : `${est.x} of ${est.k} relevant, about ${Math.round(est.estimate)} left (95% CI ${Math.floor(est.low)}–${Math.ceil(est.high)})`}</span>
      ${r ? `<span>Ranking</span><span>${esc(MODELS[r.trained.model])} on ${r.trained.n} decisions${rankingBusy(stage) ? ', retraining' : ''}</span>` : ''}
      ${median ? `<span>Median time on record</span><span>${(median / 1000).toFixed(median < 10000 ? 1 : 0)} s (n ${timed})</span>` : ''}
    </div>
`,
    wire: el => { el.querySelector('[data-stop-after]').onchange = e => { setRank({ stopAfter: Math.max(0, Math.floor(Number(e.target.value)) || 0) }); ctx.rerender(); }; el.querySelector('#scr-check').onclick = async () => {
      const openIds = queue(get(), stage, reviewer()).open.map(p => p.id);
      const v = await ask(`Random check sample of the ${openIds.length} records to screen`, { value: String(Math.min(openIds.length, Math.max(20, Math.round(openIds.length * 0.05)))), confirm: 'Draw' });
      const n = Math.round(Number(v)); if (!(n > 0)) return;
      const seed = Math.floor(Math.random() * 2 ** 31);
      addBatches([{ name: `Check sample (${Math.min(n, openIds.length)})`, kind: 'check', stage, ids: drawIds(openIds, n, { seed }), reviewers: [reviewer() || 'Any'], seed, pool: openIds.length }], { by: reviewer() });
      show = 'open'; pick = null; filterBar?.(); ctx.rerender();
    }; } };
}

// ---- the conflicts view (plan E5) ----------------------------------------------
// Both reviewers' decisions side by side, with their reasons and notes, and a
// resolution: one reviewer's call, or a third decision, always with the reason
// for it. The reviewers' own decisions are never changed; a resolution can be
// reopened, and both are in the log.
function renderConflict(el, ctx, s, c) {
  if (!c) {
    el.innerHTML = `<div class="panel scr-rec">${importNotice()}<div class="panel-body">${emptyState({ icon: 'check', title: 'No disagreements', actions: [{ id: 'to-open', label: 'To decide', icon: 'run' }] })}</div></div>`;
    el.querySelector('#to-open').onclick = () => { show = 'open'; pick = null; filterBar?.(); ctx.rerender(); };
    wireImportNotice(el, ctx);
    return;
  }
  pick = c.paper.id;
  const p = c.paper, r = c.resolution, rules = rulesOf(s), me = reviewer();
  const reasons = [...rules.map(x => `${x.id}: ${x.text}`), ...REASONS];
  const takes = [...c.decisions.map(d => [`by:${d.by}`, `Take ${d.by}: ${cap(d.decision)}${d.reason ? ` (${d.reason.split(':')[0]})` : ''}`]), ...['include', 'exclude'].map(v => [`as:${v}`, cap(v)])];
  const foot = r ? uiBar(resolvedFootSpec({ message: `Resolved as ${cap(r.decision)}${r.by ? ` by ${r.by}` : ''}` })) : uiBar(resolveFootSpec({ takes }));
  el.innerHTML = `<div class="panel scr-rec">${importNotice()}
    <div class="panel-body scr-body">
      <h3 class="scr-title">${esc(p.title)}</h3>
      <div class="scr-meta">${esc([stageOf(stage).label, authorLine(p.authors), journalDisplay(p.journal), p.year].filter(Boolean).join('; '))}</div>
      <table class="scr-conf-table"><thead><tr><th>Reviewer</th><th>Decision</th><th>Reason</th><th>Note</th><th>When</th></tr></thead><tbody>
        ${c.decisions.map(d => `<tr><td>${esc(d.by)}</td><td class="d-${esc(d.decision)}">${esc(cap(d.decision))}</td><td>${esc(d.reason || '')}</td><td>${esc(d.note || '')}</td><td class="meta">${esc(when(d.at))}</td></tr>`).join('')}
        ${r ? `<tr class="scr-conf-res"><td>${esc(r.by || '')}</td><td class="d-${esc(r.decision)}">${esc(cap(r.decision))}</td><td>${esc(r.reason || '')}</td><td>${esc([r.picked ? `${r.picked}'s decision` : 'Third decision', r.why].filter(Boolean).join(': '))}</td><td class="meta">${esc(when(r.at))}</td></tr>` : ''}
      </tbody></table>
      ${p.abstract ? `<div class="scr-abs">${abstractHtml(p.abstract)}</div>` : abstractsLoading() ? '<div class="scr-abs" aria-busy="true"></div>' : '<div class="scr-abs-none"><span>No abstract</span></div>'}
    </div>
    <div class="scr-footer">${foot}</div>
  </div>`;
  { const hl = highlights(s); if (!hl.off) markTerms([el.querySelector('.scr-title'), el.querySelector('.scr-abs')], highlightPattern(hl.include, hl.exclude)); }
  recordActs.open = () => openStudy(ctx, p.id);
  wireImportNotice(el, ctx);
  el.querySelector('#res-reopen')?.addEventListener('click', async () => {
    const why = await ask('Reason for reopening', { placeholder: 'Reason', confirm: 'Reopen' });
    if (!why?.trim()) return;
    await reopen(stage, p.id, { by: me, why }); ctx.rerender(); ctx.refreshCounts();
  });
  const take = el.querySelector('#res-take'); if (!take) return;
  const why = el.querySelector('#res-why'), go = el.querySelector('#res-go');
  const choice = () => { const [k, v] = take.value.split(':'); const d = k === 'by' ? c.decisions.find(x => x.by === v) : null;
    return { decision: d ? d.decision : v, picked: d ? d.by : '', reason: d ? d.reason || '' : '' }; };
  const check = () => { go.disabled = !why.value.trim(); };
  take.onchange = check; why.oninput = check; check();
  const finish = async (ch, reason) => {
    await resolve(stage, p.id, ch.decision, { reason, by: me, picked: ch.picked, why: why.value });
    const next = conflicts(get(), stage).find(x => x.paper.id !== p.id);
    pick = next?.paper.id || p.id; ctx.rerender(); ctx.refreshCounts();
  };
  // An exclusion needs its reason: a reviewer's own stands, any other is asked for in a menu that stands on Resolve.
  go.onclick = () => {
    const ch = choice(); if (go.disabled) return;
    if (!me) { ctx.go('settings'); return; }
    if (ch.decision !== 'exclude' || ch.reason) { finish(ch, ch.reason); return; }
    const at = go.getBoundingClientRect();
    showMenu({ x: at.left, y: at.top - 4 }, [{ heading: 'Reason for exclusion' }, ...reasons.map(r => ({ label: r, run: () => finish(ch, r) }))], { minWidth: Math.max(240, at.width) });
  };
  why.addEventListener('keydown', e => { if (e.key === 'Enter' && !go.disabled) { e.preventDefault(); go.click(); } });
}

// ---- a reviewer sheet's import (screening-sheets.mjs): its result is a notice at the top of the page until it is dismissed ---------
let imported = null;   // { file, text }
const importNotice = () => imported ? `<div class="scr-amend">${uiNotice({ id: 'scr-imported', label: 'Reviewer sheet imported', text: imported.text, dismissible: true,
  actions: imported.conflicts && show !== 'disagreements' ? [{ id: 'scr-imported-show', label: 'Show disagreements' }] : [] })}</div>` : '';
function wireImportNotice(el, ctx) {
  el.querySelector('#scr-imported-dismiss')?.addEventListener('click', () => { imported = null; ctx.rerender(); });
  el.querySelector('#scr-imported-show')?.addEventListener('click', () => { show = 'disagreements'; pick = null; sub = null; filterBar?.(); ctx.rerender(); });
}

/** The re-screen's answer for an excluded record it would no longer exclude: folded like a proposal, and kept apart from the proposals. */
function sweepMarkup(s, cur, rules) {
  const id = cur.id;
  const sw = sweepOf(s, stage), r = sw?.results?.[id];
  // a scenario's sweep answers the question its decision asks, so an exclusion it proposes is shown too
  if (!r || (r.verdict === 'exclude' && !sw.scenario)) return '';
  const rec = screenRecommendation(r, sw.scenario ? rules : rules.filter(rule => rule.id !== sw.rule), cur, stage);
  return `<details class="scr-proposal">
    <summary><span class="scr-proposal-label">${esc(sw.scenario ? 'Re-screen for this scenario' : `Re-screen without ${sw.rule}`)}</span><strong>${esc(rec.label)}</strong><span class="meta">${esc(sw.model || '')}</span></summary>
    <div class="scr-proposal-detail">${reviewReasons(rec)}${r.note ? `<p>${esc(r.note)}</p>` : ''}<p class="meta">${esc(sw.ruleText ? `${sw.rule}: ${sw.ruleText}` : sw.rule)}</p></div>
  </details>`;
}

function reviewReasons(rec) {
  if (!rec?.reasons?.length) return '';
  return '<ul class="scr-review-reasons">' + rec.reasons.map(reason => '<li>' + esc(reason) + '</li>').join('') + '</ul>';
}
/** Show the recommendation beside the manual decision and put the reason for a warning in view. */
function criterionEvidence(pr, rules, pagerId = 'scr-source-criteria') {
  const answers = new Map((pr.criteria || []).map(c => [c.id, c]));
  const page = pagedList(pagerId, rules, { label: 'criteria', size: SUMMARY_PAGE_SIZE });
  return uiList({ label: 'Criterion evidence', rows: page.items.map(rule => {
    const a = answers.get(rule.id);
    const answer = a?.met === true ? 'yes' : a?.met === false ? 'no' : a?.met || 'unclear';
    return uiRow({ main: { html: esc([rule.id, rule.question || rule.text].filter(Boolean).join(' — ')),
      detail: [cap(answer), a?.quote && '“' + a.quote + '”', a?.note].filter(Boolean).map(esc), wrap: true } });
  }) }) + page.pager;
}
function proposalMarkup(pr, rules, cur, s) {
  const rec = recommendation(s, cur, rules, pr);
  if (!rec) return '';
  const label = stage === 'ft' && !s.protocol?.scenario && s.eligibilityReview?.studies?.[cur.id] ? 'Full-text recommendation' : 'AI recommendation';
  const failedRule = pr?.verdict === 'exclude' ? reasonOf(pr, rules)[0] || '' : '';
  pr ||= {};
  const passes = Array.isArray(pr.passes) && pr.screeningVersion?.startsWith('abstract-screening-v')
    ? `<details class="scr-passes"><summary>Three saved responses</summary>${pr.passes.map(p => `<p>Pass ${esc(p.pass)}: ${esc(p.action === 'advance' ? 'Full-text review' : cap(p.action || 'Missing answer'))}; ${esc(p.answers?.screening?.choice || p.answers?.exclusion?.choice || 'Missing answer')}${p.lowSupport ? '; Weak exclusion score' : ''}${p.internallyInconsistent ? '; Conflicting answers' : ''}</p>`).join('')}</details>`
    : '';
  return `<details class="scr-proposal" data-ai-level="${esc(rec.level)}">
    <summary><span class="scr-proposal-label">${esc(label)}</span><strong>${esc(rec.label)}</strong></summary>
    <div class="scr-proposal-detail">
      ${reviewReasons(rec)}
      ${pr.model ? `<p class="meta">${esc(pr.model)}${pr.p != null && Number.isFinite(Number(pr.p)) ? `, model score ${esc(num2(pr.p))}` : ''}</p>` : ''}
      ${pr.jev?.model ? `<p class="meta">Decision model ${esc(pr.jev.model)}</p>` : ''}
      ${pr.triageNote ? `<p>${esc(pr.triageNote)}</p>` : ''}
      ${pr.adjudication?.reason ? `<p><strong>Independent assessment</strong><br>${esc(pr.adjudication.reason)}</p>` : ''}
      ${pr.adjudication?.basis ? `<p class="meta">${esc(pr.adjudication.basis)}</p>` : ''}
      ${!pr.adjudication?.reason && failedRule ? `<p>${esc(failedRule)}</p>` : ''}
      ${rules.length && pr.verdict && !pr.screeningVersion?.startsWith('abstract-screening-v') ? '<div id="scr-criterion-evidence"></div>' : ''}
      ${passes}
    </div>
  </details>${rec.needsReview ? `<p class="scr-review-warning">${icon('warn', { size: 14 })}<span><strong>Needs review.</strong> ${esc(rec.reasons[0] || 'Check the eligibility criteria.')}</span></p>` : ''}`;
}

let menuActions = null;   // the record in view's decisions, for the menu bar's Decision menu
/** The menu bar's Decision menu while a record is in view (desktop): the queue's keys as rows. */
export function menus() {
  if (!menuActions) return [];
  const a = menuActions;
  return [{ title: 'Decision', items: [
    { label: 'Include', run: a.include }, { label: 'Exclude…', run: a.exclude }, { label: 'Uncertain', run: a.uncertain }, '-',
    { label: 'Skip', run: a.skip }, { label: 'Open Document', run: a.open }, '-', { label: 'Take Back Last Decision', run: a.undo }] }];
}
export function render(el, ctx) {
  // a sub-page is the page alone: the list pane is not drawn beside it (the shell's focus mode), and it comes back with Back
  if (sub && get().papers.length) { shownCtx = ctx; ctx.focus?.(true); renderSub(el, ctx); return; }
  sub = null; ctx.focus?.(false);
  if (verifying()) { menuActions = null; shownCtx = ctx; V.render(el, ctx); return; }
  renderPage(el, ctx); syncBar();
}
// ---- the record page's strip and criteria (plan v1: counts as chips over the record, the criteria beside it) ----------------------
/** Which chip is on: To decide, or the records of one decision (the list's show and decision filter, set together). */
function shownChip() {
  if (show === 'open' && !recFilter.decision) return 'open';
  return show === 'all' && ['include', 'exclude', 'uncertain'].includes(recFilter.decision) ? recFilter.decision : '';
}
/** The chips over the record (To decide and each decision, with counts) and where the record stands in the list. */
function showStrip(s, cur, open) {
  if (show === 'disagreements' || verifying()) return '';
  const n = decisionCounts(s), names = decisionNames(), list = rows(s), at = list.findIndex(p => p.id === cur.id), on = shownChip();
  // another choice of the list's title or filter (Decided, a reason, a label) leaves the chips unpressed: the bar then holds the count only
  return `<div class="scr-show">${uiBar({ kind: 'tools', label: 'Records shown', id: 'scr-show-bar',
    ...(on ? { view: { id: 'scr-show', label: 'Show', attr: 'data-scr-show', kind: 'segmented', value: on,
      items: [['open', `To decide ${num(open.length)}`], ['include', `${names.include} ${num(n.include)}`], ['exclude', `${names.exclude} ${num(n.exclude)}`], ['uncertain', `${names.uncertain} ${num(n.uncertain)}`]] } } : {}),
    status: { text: at >= 0 ? `Record ${num(at + 1)} of ${num(list.length)}` : '', ch: 24 } })}</div>`;
}
function wireShowStrip(el, ctx) {
  el.querySelectorAll('[data-scr-show]').forEach(b => b.onclick = () => {
    const k = b.dataset.scrShow;
    if (k === 'open') { show = 'open'; recFilter = { ...recFilter, decision: '' }; } else { show = 'all'; recFilter = { ...recFilter, decision: k }; }
    pick = null; filterBar?.(); listRefresh?.(); ctx.rerender();
  });
}
const MET_WORD = { yes: 'Met', no: 'Not met', unclear: 'Unclear', uncertain: 'Unclear' };
/** The stage's criteria beside the record: code, wording, and the proposal's answer for this record where there is one. */
function criteriaSide(rules, pr) {
  if (!rules.length) return '';
  const met = new Map((pr?.criteria || []).map(c => [c.id, MET_WORD[c.met] || '']));
  return `<aside class="scr-side" aria-label="Criteria"><h4 class="scr-side-title">Criteria</h4>${uiList({ id: 'scr-criteria', label: 'Criteria', cols: ['met'], rows: rules.map(r => uiRow({
    main: { html: `<span class="scr-crit"><span class="scr-crit-code">${esc(r.id)}</span>${esc(r.text || '')}</span>` },
    cells: [{ col: 'met', kind: 'text', ch: 8, html: esc(met.get(r.id) || '') }] })) })}</aside>`;
}

function renderPage(el, ctx) {
  menuActions = null; shownCtx = ctx;
  for (const k of Object.keys(recordActs)) delete recordActs[k];
  const s = get(), w = writer();   // one writer for this render: main's decisions, or the scenario's overlay
  // The list tools hold counts and the decision log: when a decision changed any of them they are drawn again.
  if (filterBar && toolsKey(s) !== toolsDrawn) filterBar();
  if (!s.papers.length) {
    el.innerHTML = emptyState({ icon: 'screening', title: 'No records to screen',
      actions: [{ id: 'e-search', label: 'Search', icon: 'search', primary: true },
                { id: 'e-lib', label: 'Import records', icon: 'import' }] });
    el.querySelector('#e-search').onclick = () => ctx.go('search');
    el.querySelector('#e-lib').onclick = () => ctx.go('library');
    return;
  }

  // Disagreements: a human conflict opens the conflict editor; any other record of the view is drawn as in All
  if (show === 'disagreements') { const d = disagreementAt(s); if (!d || d.conflict) { renderConflict(el, ctx, s, d?.conflict); return; } pick = d.paper.id; }
  // The first ranking of a session repaints the record's line (its relevance
  // score), unless the reviewer is typing in this view.
  rankedUnsub?.();
  rankedUnsub = onRanked(st => { if (st === stage && el.isConnected && !el.contains(document.activeElement) && !noteDrafts.size) { rankedUnsub?.(); rankedUnsub = null; setTimeout(() => { if (!el.isConnected) return; if (toTop) { toTop = false; pick = rows(get())[0]?.id || pick; } ctx.rerender(); }, 0); } });
  const { dual, me, pool, open, outstanding, cur, rules, jevCfg, jevOk, textOk, amended } = recordState(s);
  const drawnStage = stage, generation = projectGeneration();
  const { todo } = narrowed(s, outstanding);
  const mine = cur ? decisionOf(s, cur.id) : null;
  const abstract = cur?.abstract || '';
  const props = propsOf(s), sc0 = w.scenario;

  if (!cur) {
    const done = !open.length && pool.length && show !== 'disagreements' && !(stage === 'ta' && queue(s, 'ft').open.length);
    el.innerHTML = done ? `<div class="panel scr-rec"><div class="panel-body"><section class="scr-done" aria-labelledby="scr-done-title"><h3 class="scr-done-title" id="scr-done-title">Nothing outstanding</h3>${decidedCounts(s, pool)}</section></div></div>`
      : `<div class="panel scr-rec"><div class="panel-body">${emptyState({ icon: 'check',
      // "No included records" only when there are none; a full-text stage with every record assessed has nothing outstanding
      title: show === 'disagreements' && pick ? 'Assigned to another reviewer' : open.length && !todo.length ? `${open.length} skipped` : !open.length ? (stage === 'ta' || pool.length ? 'Nothing outstanding' : 'No included records to assess') : 'Choose a record',
      detail: '',
      actions: show === 'disagreements' ? [] : open.length && !todo.length ? [{ id: 'unskip', label: 'Show skipped', icon: 'run' }]
        : !open.length && stage === 'ta' && queue(s, 'ft').open.length ? [{ id: 'go-ft', label: 'Full text', icon: 'file', primary: true }]
        : [] })}</div></div>`;   // the list's own Decided tab shows the decided records: no second button for it
    el.querySelector('#unskip')?.addEventListener('click', () => { skipped.clear(); ctx.rerender(); });
    // a count opens the decided records of that decision in the list (v1 plan, Screening: Included, Excluded and Conflicts counts)
    el.querySelectorAll('[data-scr-count]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.scrCount;
      if (k === 'disagreements') { show = 'disagreements'; recFilter = { ...NO_FILTER }; } else { show = 'decided'; recFilter = { ...NO_FILTER, decision: k }; }
      pick = null; filterBar?.(); ctx.rerender(); }));
    el.querySelector('#go-ft')?.addEventListener('click', () => { stage = 'ft'; pick = null; ctx.rerender(); });
    return;
  }

  if (onScreen.id !== cur.id || onScreen.stage !== stage) onScreen = { id: cur.id, stage, at: performance.now(), hidden: 0, hiddenAt: document.hidden ? performance.now() : 0 };
  const labelText = labelNames(s, cur.id, labelScope(s)).join(', ');
  el.innerHTML = `<div class="panel scr-rec">
      ${amended ? `<div class="scr-amend">${uiNotice(amendedNotice())}</div>` : ''}${importNotice()}
      ${showStrip(s, cur, open)}
      <div class="panel-body scr-body"><div class="scr-two">
        <div class="scr-record-content">
        <h3 class="scr-title">${esc(cur.title)}</h3>
        <div class="scr-meta">${esc([authorLine(cur.authors), journalDisplay(cur.journal), cur.year, labelText].filter(Boolean).join('; '))}</div>
        ${decisionMarkup(mine)}
        ${queueFilter === 'sample' ? '' : proposalMarkup(props[cur.id], rules, cur, s)}
        ${queueFilter === 'sample' ? '' : sweepMarkup(s, cur, rules)}
        ${stage === 'ft' && !cur.pdf ? `<div class="scr-abs-none"><span>No full text attached</span>
             <button id="to-library">${withIcon('library', 'Library')}</button></div>` : ''}
        ${abstract
          ? `<div class="scr-abs">${abstractHtml(abstract)}</div>`
          : `<div class="scr-abs-none"><span id="abs-state">${!(cur.doi || cur.pmid) ? 'No abstract saved' : cur.abstractTried ? 'No abstract found' : 'Fetching abstract'}</span>
               ${cur.doi || cur.pmid ? `<button id="fetch-abs"${!cur.abstractTried ? ' hidden' : ''}>${withIcon('download', cur.abstractTried ? 'Try again' : 'Fetch abstract')}</button>` : ''}</div>`}
        <div class="scr-assess" id="assess-out" hidden></div>
        </div>
        ${criteriaSide(rules, queueFilter === 'sample' ? null : props[cur.id])}
      </div></div>
      <div class="scr-footer">${uiBar(footSpec({ mine, note: noteDrafts.get(cur.id) ?? '' }))}</div>
    </div>`;
  tick(stage);
  wireShowStrip(el, ctx);
  { const hl = highlights(s); if (!hl.off) markTerms([el.querySelector('.scr-title'), el.querySelector('.scr-abs')], highlightPattern(hl.include, hl.exclude)); }

  const evidence = el.querySelector('#scr-criterion-evidence');
  if (evidence) {
    const details = evidence.closest('details');
    const draw = () => {
      evidence.innerHTML = criterionEvidence(props[cur.id] || {}, rules);
      wirePagedList(evidence, 'scr-source-criteria', draw);
    };
    details.ontoggle = () => { if (details.open && !evidence.childElementCount) draw(); };
  }
  el.querySelector('#protocol-changes')?.addEventListener('click', () => ctx.go('protocol'));
  wireImportNotice(el, ctx);
  el.querySelector('#to-library')?.addEventListener('click', () => ctx.go('library'));
  // Assess this record (the title bar's More): the answer is written under the abstract; the bar's entry waits meanwhile.
  recordActs.assess = async b => {
    const out = el.querySelector('#assess-out'); if (!out) return;
    if (b) b.disabled = true; out.hidden = false; out.textContent = 'Assessing';
    try {
      const cfg = modelFor('screen'), at = stage;
      const a = await assessRecord(cur, rules, cfg), model = cfg.model;
      if (!out.isConnected || at !== stage || pick !== cur.id) return;
      const rec = screenRecommendation({ ...a, ...stamp(sc0, rules) }, rules, cur, at);
      const draw = () => { out.innerHTML = `<div class="scr-assess-line"><strong>${esc(rec.label)}</strong>
          <span class="meta">AI recommendation, ${esc(model)}</span></div>${reviewReasons(rec)}${criterionEvidence(a, rules, 'scr-assess-criteria')}`;
        wirePagedList(out, 'scr-assess-criteria', draw); };
      draw();
    } catch (err) { out.textContent = err.message.slice(0, 120); }
    if (b) b.disabled = false;
  };
  // After a decision or a skip, the next record to decide opens: the one after
  // this in the list, else the one before.
  // The list as shown (stage, status, proposal and record filters), so a
  // decision under a filter moves to the next record the filter shows.
  const shown = rows(s);
  const nextAfter = () => { const i = shown.findIndex(p => p.id === cur.id); return i < 0 ? (todo[0]?.id || null) : (shown[i + 1] || shown[i - 1] || null)?.id || null; };
  const skip = () => { const n = nextAfter(); skipped.add(cur.id); pick = n; ctx.rerender(); };
  // Plan E7: the decision model proposes for the whole queue, eight in
  // flight; what it is unsure of goes to the text model for a note. Without a
  // decision model the text model takes every record. Each result is a
  // proposal, never a decision.
  recordActs.propose = async () => {
    // A text-model proposal that already carries the decision model's result
    // (the second tier) has been through the decision model: not sent again.
    const list = outstanding.filter(p => !props[p.id] || (jevOk && props[p.id].tier !== 'jev' && !props[p.id].jev));
    // what the decision model left uncertain and the text model has not seen
    const pending = jevOk ? outstanding.filter(p => props[p.id]?.tier === 'jev' && props[p.id].verdict === 'uncertain') : [];
    if (!list.length && !pending.length) return;
    const est = list.reduce((a, p) => a + estimateTokens(`${p.title} ${p.abstract || ''} ${rules.map(c => c.question || c.text).join(' ')}`), 0);
    const second = textOk;
    const n = list.length || pending.length;
    // Two models when the project asks for it and no decision model leads: each record costs two calls.
    const other = !jevOk ? secondScreenModel() : null;
    const two = other && configured(other) ? other : null;
    // the shared run preview (lib/run-preview.mjs): where the records go, the model(s), the estimate and the data classes, before anything is sent
    const preview = await import('../lib/run-preview.mjs');
    const ok = await preview.confirmRun({ title: `Propose for ${n} ${n === 1 ? 'record' : 'records'}?`, confirm: 'Propose', items: { n, noun: 'record' }, classes: preview.promptSends(SCREEN_ASSESS),
      // only the uncertain left: they go to the text model alone (the preview named the decision model)
      cfgs: jevOk ? [...(list.length ? [jevCfg] : []), ...(second ? [modelFor('screen')] : [])] : [modelFor('screen'), ...(two ? [two] : [])],
      tokens: list.length ? { inTokens: est * (jevOk ? 3 : two ? 2 : 1), outTokens: null, ...(jevOk && second ? { to: jevCfg.model } : {}) } : null,
      // each model's part of the run, on its own line under where the records go
      roles: jevOk ? [...(list.length ? ['every record, three cross-check passes'] : []), ...(second ? [list.length ? 'the uncertain ones' : plural(pending.length, 'uncertain record')] : [])] : two ? ['every record', 'every record, as a second reviewer'] : [] });
    if (!ok || projectGeneration() !== generation || stage !== drawnStage || writer().scenario !== sc0 || rulesKey(rulesOf(get())) !== rulesKey(rules)) return;
    const st0 = drawnStage;
    const batched = (cfg, label, kind, records, extra = {}) => import('../lib/claude-batch.mjs')
      .then(b => b.startBatch(kind, cfg, records, { stage: st0, scenario: sc0 || '', rules, fingerprint: sc0 ? rulesKey(rules) : '', ...extra }, { label: `${label}: ${stageOf(st0).label}` }));
    const after = (p, stopped = 'Proposals stopped') => p.then(() => '', err => `${stopped}: ${err.message.slice(0, 120)}`)
      .then(msg => { if (el.isConnected && stage === st0) ctx.rerender(msg); });
    // Two models, one of them on a Claude connection in batch mode (the second when both are): the other answers now, and the batch
    // completes each pair when it ends (lib/claude-batch.mjs, screen-pair). Its answers wait in the run, so a restart loses none.
    const pairAt = two ? (batchMode(two) ? 1 : batchMode(modelFor('screen')) ? 0 : -1) : -1;
    if (pairAt >= 0) {
      const cfgs = [modelFor('screen'), two], now = cfgs[1 - pairAt], items = {};
      let stopped = false;
      after(runJob('screen', `Proposals, first of two models: ${stageOf(st0).label}`, async h => {
        let done = 0; h.count(0, list.length);
        await assessMany(list, rules, now, { stop: () => h.stopped(), onEach: (r, a) => { h.count(++done, list.length); if (a && a.verdict) items[r.id] = a; } });
        stopped = h.stopped();
        return `${done} of ${list.length}`;
      }, { stage: st0 }).then(async () => {
        const b = await import('../lib/claude-batch.mjs'), ids = list.filter(r => items[r.id]);
        if (stopped || !ids.length || generation !== projectGeneration()) return;
        await batched(cfgs[pairAt], 'Batch proposals, two models', 'screen-pair', ids,
          { models: cfgs.map(c => c.model), at: pairAt, items: Object.fromEntries(ids.map(r => [r.id, b.keptAnswer(items[r.id])])) });
      }));
      ctx.rerender(); return;
    }
    if (two) {
      const cfg = modelFor('screen');
      runJob('screen', `Proposals, two models: ${stageOf(st0).label}`, async h => {
        let done = 0; h.count(0, list.length);
        await proposeUnanimous(list, rules, [cfg, two], { stop: () => h.stopped(), onEach: (r, proposal) => {
          h.count(++done, list.length); tick(st0);
          if (generation !== projectGeneration()) return;
          update(st => { propLane(st, st0, sc0)[r.id] = { ...proposal, ...stamp(sc0, rules) }; return st; });
        } });
        return `${done} of ${list.length}`;
      }, { stage: st0 }).then(() => '', err => `Proposals stopped: ${err.message.slice(0, 120)}`)
        .then(msg => { if (el.isConnected && stage === st0) ctx.rerender(msg); });
      ctx.rerender(); return;
    }
    if (!jevOk) {
      const cfg = modelFor('screen');
      // Batch mode (Settings, the Claude connection): one Message Batch at half price, applied when it ends, even after a restart.
      if (batchMode(cfg)) { after(batched(cfg, 'Batch proposals', 'screen', list)); ctx.rerender(); return; }
      runJob('screen', `Proposals: ${stageOf(st0).label}`, async h => {
        let done = 0; h.count(0, list.length);
        await assessMany(list, rules, cfg, { stop: () => h.stopped(), onEach: (r, a) => {
          h.count(++done, list.length); tick(st0);
          if (a && a.verdict && generation === projectGeneration()) update(st => {
            propLane(st, st0, sc0)[r.id] = { ...a, model: cfg.model, at: new Date().toISOString(), tier: 'llm', ...stamp(sc0, rules) }; return st; });
        } });
        return `${done} of ${list.length}`;
      }, { stage: st0 }).then(() => '', err => `Proposals stopped: ${err.message.slice(0, 120)}`)
        .then(msg => { if (el.isConnected && stage === st0) ctx.rerender(msg); });
      ctx.rerender(); return;
    }
    const store = (r, a, tier, extra = {}) => generation === projectGeneration() && update(st => {
      propLane(st, st0, sc0)[r.id] = { ...a, model: tier === 'jev' ? jevCfg.model : modelFor('screen').model, at: new Date().toISOString(), tier, ...stamp(sc0, rules), ...extra }; return st; });
    // the text model's pass over the uncertain as a batch when its connection is in batch mode (lib/claude-batch.mjs, screen-unsure)
    const textBatch = second && batchMode(modelFor('screen'));
    let toBatch = [];
    runJob('screen', `Decision model: ${stageOf(st0).label}`, async h => {
      const unsure = pending.slice(); let done = 0;
      if (list.length) {
        h.count(0, list.length);
        await screenMany(list, rules, jevCfg, { stage: st0, stop: () => h.stopped(), onEach: (r, a) => {
          h.count(++done, list.length); tick(st0);
          if (a && a.verdict) { store(r, a, 'jev'); if (a.verdict === 'uncertain') unsure.push(r); }
        } });
      }
      if (unsure.length && !h.stopped() && textBatch) { toBatch = unsure; return `${list.length} screened, ${unsure.length} to the text model as a batch`; }
      if (unsure.length && !h.stopped() && second) {
        h.progress(`Text model: ${unsure.length} uncertain`); done = 0; h.count(0, unsure.length); tick(st0);
        await assessMany(unsure, rules, modelFor('screen'), { stop: () => h.stopped(), onEach: (r, a) => {
          h.count(++done, unsure.length); tick(st0);
          if (a && a.verdict) store(r, a, 'llm', { jev: (sc0 ? getStore().scenarioProposals?.[sc0] : getStore().proposals)?.[st0]?.[r.id] });
        } });
      }
      return `${list.length} screened, ${unsure.length} to the text model`;
    }, { stage: st0 }).then(() => generation === projectGeneration() && toBatch.length && batched(modelFor('screen'), 'Batch, the uncertain to the text model', 'screen-unsure', toBatch))
      .then(() => '', err => `Screening stopped: ${err.message.slice(0, 120)}`)
      .then(msg => { if (el.isConnected && stage === st0) ctx.rerender(msg); });
    ctx.rerender();
  };
  el.querySelector('#skip')?.addEventListener('click', skip);
  // No abstract on record but an identifier to fetch it by: fetch it now, once.
  if (!abstract && (cur.doi || cur.pmid) && !cur.abstractTried) {
    const id = cur.id;
    // the record's own entry: main's, or a scenario's own record (s.scenarioPapers)
    const recOf = st => st.papers.find(x => x.id === id) || (st.scenarioPapers || []).find(x => x.id === id);
    // a scenario's own record is read only when main has no such id, and then once the scenario records are in (plan §4.15)
    const edit = fn => getStore().papers.some(x => x.id === id) ? update(fn) : withSections('scenarioPapers', () => update(fn));
    edit(st => { const p = recOf(st); if (p) p.abstractTried = true; return st; });
    const same = () => el.isConnected && el.querySelector('.scr-title')?.textContent === cur.title;
    fetchAbstract(cur).then(text => {
      if (text) edit(st => { const p = recOf(st); if (p) p.abstract = text; return st; });
      if (same()) ctx.rerender();
    }).catch(err => {
      const n = el.querySelector('#abs-state'), b = el.querySelector('#fetch-abs');
      if (n) n.textContent = `Abstract: ${err.message.slice(0, 60)}`; if (b) b.hidden = false;
    });
  }
  el.querySelector('#fetch-abs')?.addEventListener('click', async () => {
    const b = el.querySelector('#fetch-abs'), n = el.querySelector('#abs-state'); b.disabled = true; n.textContent = 'Fetching abstract';
    const id = cur.id;
    try {
      const text = await fetchAbstract(cur);
      if (!text) { n.textContent = 'No abstract found'; b.disabled = false; return; }
      const setAbstract = () => update(st => { const p = st.papers.find(x => x.id === id) || (st.scenarioPapers || []).find(x => x.id === id); if (p) p.abstract = text; return st; });
      if (getStore().papers.some(x => x.id === id)) setAbstract(); else await withSections('scenarioPapers', setAbstract);
      ctx.rerender();
    } catch (err) { n.textContent = `Abstract: ${err.message.slice(0, 60)}`; b.disabled = false; }
  });

  // One decision per render: the record on screen is the one decided, and a
  // held key or a double click cannot decide the next one too.
  let settled = false;
  const commit = (d, reason = '') => {
    if (settled) return;
    if (dual && !me) { ctx.go('settings'); return; }
    settled = true;
    const n = mine ? cur.id : nextAfter();
    taken.push({ stage, id: cur.id, prior: w.priorOf(s, stage, cur.id, me), by: me, w });
    if (taken.length > TAKEN_MAX) taken.shift();
    const note = (el.querySelector('#scr-note')?.value || '').trim();
    w.decide(stage, cur.id, d, { reason, by: me, note, ms: timeOnRecord() });
    dropSweepResult(stage, cur.id, w.scenario);   // decided again: no longer open in the re-screen
    noteDrafts.delete(cur.id);
    pick = n;
    ctx.rerender(); ctx.refreshCounts();
  };
  // Exclude asks for a reason before anything is recorded. The reasons are a menu under the button: it opens over the page, so nothing
  // is drawn between the record and the bar, and Escape or a click outside withdraws it.
  const askReason = () => {
    const anchor = el.querySelector('#scr-exclude'); if (!anchor || settled) return;
    const at = anchor.getBoundingClientRect();   // the bar is at the bottom of the window: the menu stands on it, so the button stays in view
    showMenu({ x: at.left, y: at.top - 4 }, [{ heading: 'Reason for exclusion' }, ...[...rules.map(c => `${c.id}: ${c.text}`), ...REASONS, LANGUAGE_REASON].map(r => ({ label: r, run: () => commit('exclude', r) }))], { minWidth: Math.max(240, at.width) });
  };
  el.querySelectorAll('[data-d]').forEach(b => b.onclick = () =>
    b.dataset.d === 'exclude' ? askReason() : commit(b.dataset.d));
  recordActs.open = () => openStudy(ctx, cur.id);
  const noteIn = el.querySelector('#scr-note');
  noteIn.addEventListener('input', () => { if (noteIn.value) noteDrafts.set(cur.id, noteIn.value); else noteDrafts.delete(cur.id); });
  noteIn.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); noteIn.blur(); } });
  // Z: the last decision this session is put back and its record shown (Undo in the title bar does the same).
  const takeBack = () => { if (settled || !taken.length) return; settled = true; takeBackLast(); };

  menuActions = { include: () => commit('include'), exclude: askReason, uncertain: () => commit('uncertain'), skip, open: () => openStudy(ctx, cur.id), undo: takeBack };
  ctx.onKey(e => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (['SELECT', 'INPUT', 'TEXTAREA'].includes(e.target.tagName) || e.target.isContentEditable || e.target.closest?.('.menu')) return;
    const k = e.key.toLowerCase();
    if (k === 'i') commit('include');
    else if (k === 'e') askReason();
    else if (k === 'u') commit('uncertain');
    else if (k === 's') skip();
    else if (k === 'o') openStudy(ctx, cur.id);
    else if (k === 'z') takeBack();
    else if (k === 'n') noteIn.focus();
    else return;
    e.preventDefault();
  });
}
