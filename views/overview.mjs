import { views_registry$REGISTRY as REGISTRY } from "../boot.mjs";
import { lib_ui_components$stageSummary as stageSummary } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow, lib_ui_actions$uiRowEnd as uiRowEnd, lib_ui_actions$watchWidth as watchWidth } from "../boot.mjs";
import { lib_overview_model$attentionGroups as attentionGroups, lib_overview_model$nextStep as nextStep, lib_overview_model$proposalTotals as proposalTotals, lib_overview_model$homeRows as homeRows, lib_overview_model$RECENT_LIMIT as RECENT_LIMIT, lib_overview_model$DATED_KIND as DATED_KIND } from "../boot.mjs";
import { protocolNeeds, heldNow } from '../lib/protocol-fields.mjs';
// Overview: where the paper stands, and what still needs a person (plan §2 — the first item in the
// navigation, and "progress" shown as unresolved work rather than percentages).
//
// Four blocks, none of them closed: Review stages and Needs attention, then Tasks and Recent. Nothing here is stored.
// The facts and the unresolved list are computed from the project each time, so this page cannot disagree
// with the pages it points to. The task list is the one thing that is the user's own: a quick add, and the
// next few tasks and dates; the Tasks page holds the rest, the model-driven planning and the timeline.
import { store$get as get, store$update as update, store$getVersion as getVersion, store$sectionsVersion as sectionsVersion, store$onProjectClose as onProjectClose } from "../boot.mjs";
import { dateValue } from '../lib/date-picker.mjs';
import { stages, unresolved, funnel, ago, includedStudies, recentActivity } from '../lib/progress.mjs';
import { lib_html$esc as esc } from "../boot.mjs";
import { proofChart, groupChart } from '../lib/overview-charts.mjs';
import { lib_icons$icon as icon } from "../boot.mjs";
import { nextResearchActions } from '../lib/research-workflow.mjs';
import { lib_progress_gate$checksKey as checksKey } from "../boot.mjs";
import { dueHtml, titleHtml } from '../lib/task-cells.mjs';
import { summarizeProject } from '../lib/project-summary.mjs';
import { lib_submissions$submissionSummary as submissionSummary, lib_submissions$normaliseSubmissions as normaliseSubmissions } from "../boot.mjs";
import { lib_tasks$normaliseTasks as normaliseTasks, lib_tasks$sortTasks as sortTasks, lib_tasks$makeTask as makeTask, lib_tasks$patchTask as patchTask, lib_tasks$removeTasks as removeTasks } from "../boot.mjs";
import { lib_projects$activeFolder as activeFolder, lib_projects$currentId as currentId } from "../boot.mjs";
import { lib_lazy$lazyModule as lazyModule } from "../boot.mjs";
import { lib_shell_notice$showShellNotice as showShellNotice } from "../boot.mjs";
const setup = lazyModule(() => import('./overview-setup.mjs'), 'the new project form');
// The pages this one points at load when a row is pressed, not with the Overview (the shell loads pages on first use).
const PAGES = { library: () => import('./library.mjs'), tasks: () => import('./tasks.mjs'), notes: () => import('./notes.mjs'), folder: () => import('./folder.mjs'),
  extraction: () => import('./extraction.mjs'), outputs: () => import('./outputs.mjs'), analysis: () => import('./analysis.mjs') };
const onPage = async (k, name, ...args) => (await PAGES[k]())[name](...args);
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { lib_workflow$projectMode as projectMode, lib_workflow$researchType as researchType, lib_workflow$visibleViews as visibleViews } from "../boot.mjs";
import { lib_research_types$isPrimaryType as isPrimaryType } from "../boot.mjs";
import { lib_cells$patientCountOf as patientCountOf, lib_cells$patientCaseCountOf as patientCaseCountOf, lib_cells$cellCountOf as cellCountOf } from "../boot.mjs";
export { lib_research_types$STUDY_CHOICES as STUDY_CHOICES } from "../boot.mjs";
// A case report's one patient is drawn by views/case.mjs (257 KB with its bundle writer): it loads with the Overview of a case report only,
// before the first draw (the shell awaits `prepare` where it loads this page); a draw that comes first shows nothing there and repaints on arrival.
let caseMod = null;
const loadCase = () => caseMod ? null : import('./case.mjs').then(m => { caseMod = m; });
// A review's stages (lib/overview-panel.mjs, its facts and charts) load with this page (`prepare`), not at start-up; a draw that comes first repaints on arrival.
const factsLib = lazyModule(() => import('../lib/overview-panel.mjs'), 'where the paper stands');
// the evidence checks' model loads only for a project that has checks (the startup graph's budget); the first count draws the page again
const checksLib = lazyModule(() => import('../lib/evidence-checks.mjs'), 'the evidence checks');
function checksWaiting(s) {
  if (!s.evidenceChecks) return 0;
  const m = checksLib.module();
  if (m) { const c = m.countsOf(s); return c.open + c.stale; }
  checksLib.ensure().then(() => { attentionMemo.version = -1; if (shownCtx) refreshOverview(shownCtx); }, () => {});
  return 0;
}
export const prepare = s => Promise.all([keptRobRule(), prepareOnce(s)]);
const prepareOnce = s => !projectMode(s) ? setup.ensure().then(m => m.prepare()).catch(() => {}) : researchType(s).id === 'case-report' ? loadCase()
  : factsLib.ensure().catch(() => {});   // a failed load is said where it is used

export const meta = { title: 'Overview', icon: 'home' };
export const count = (...a) => REGISTRY.overview.count(...a);

// What the button beside an unresolved item says: the view it opens.
const VIEW_NAMES = { protocol: 'Protocol', search: 'Literature', library: 'Library', screening: 'Screening',
  extraction: 'Extraction', patients: 'Patient data', appraisal: 'Appraisal', analysis: 'Analysis',
  certainty: 'Certainty', manuscript: 'Manuscript', reporting: 'Reporting', settings: 'Settings', notes: 'Notes', case: 'Case', outputs: 'Tables and figures', submissions: 'Submission' };
// The fact or unresolved item last pointed at or clicked, for model
// actions: what the person was looking at when they chose one.
let pointed = null;

const rows = (pairs, cls = '') => `<dl class="ov-bd-rows${cls}">${pairs.filter(([, v]) => v != null && v !== '').map(([k, v]) => `<div><dt title="${esc(k)}">${esc(k)}</dt><dd>${esc(String(v))}</dd></div>`).join('')}</dl>`;

/** A primary study's stages, each with where it stands, opening its view. */
const STAGE_ICON = { protocol: 'protocol', patients: 'patients', datasets: 'dataset', analysis: 'analysis', manuscript: 'manuscript', reporting: 'flow', submissions: 'send' };
function studyOverview(st) {
  return `<section class="ov-flow ov-start ov-study" aria-label="Study">
    <h2>Study</h2>
    ${stageSummary(st.map(x => ({ ...x, icon: STAGE_ICON[x.key] || 'file' })))}
  </section>`;
}
export function focus() { return pointed; }
/** What the assistant is told about this view: what is unresolved and what is due. */
export function assistContext() {
  const s = get();
  const open = warmed('unresolved', s, () => unresolved(s)).map(u => u.text).slice(0, 8);
  const due = (s.todos || []).filter(t => !t.done).map(t => `${t.text}${t.due ? ` (due ${t.due})` : ''}`).slice(0, 8);
  return [`Overview. Unresolved: ${open.join('; ') || 'none'}`, `To do: ${due.join('; ') || 'none'}`].join('\n');
}

const ATTENTION_LIMIT = 8;   // groups shown before "Show all": one line each, so eight fit beside the run at 1100 x 717
let attentionAll = false, recentAll = false;    // "Show all" survives a rerender

/** A section's title, an optional count and the one action that belongs to it: one head bar, so none of them wraps away. */
const sectionHead = (id, title, extra = {}) => uiBar({ kind: 'head', label: title, id, cls: 'panel-head', lead: { title, level: 'h2' }, ...extra });

/** The icon of the page a Needs attention row opens (the rail's own), so a row is marked by its stage; a row from the folder (an integration check) carries the folder's. */
const VIEW_ICON = { protocol: 'protocol', search: 'search', library: 'library', screening: 'screening', extraction: 'extraction', patients: 'patients', datasets: 'dataset', appraisal: 'appraisal',
  analysis: 'analysis', advancedAnalysis: 'analysis', certainty: 'certainty', manuscript: 'manuscript', figures: 'image', outputs: 'outputs', reporting: 'checklist', submissions: 'send', changes: 'changes', notes: 'note' };
export const viewIcon = id => VIEW_ICON[String(id).split(':')[0]] || (String(id).startsWith('file:') ? 'folder' : 'file');
/** One part of the work that still needs a person, on one line (owner, 6 Dec 2026: "we can make this compacter"): its stage's icon in its
 * state (the stage is named in the row's label for a screen reader), the typed name of what is outstanding there, its number at the row's end and the chevron. Nothing is written out as a
 * sentence: each item's sentence is the row's hover title and the notice of the page it opens. */
const needCount = g => g.n == null ? '' : `${g.n.toLocaleString('en')}${g.atLeast ? '+' : ''}`;
const needRow = g => uiRow({ cls: 'ov-need', attrs: { 'data-need': g.id, 'data-folder': g.folder || false, title: g.tip || false },
  main: { html: `<button type="button" class="ov-go ov-need-go" aria-label="${esc(`${g.title}: ${g.label}${g.n == null ? '' : ` ${needCount(g)}`}${g.others ? `, ${g.others} more` : ''}`)}"><span class="ov-st-go ov-need-dot" data-mark="${g.block ? 'failed' : 'warning'}" aria-hidden="true">${icon(g.folder ? 'folder' : viewIcon(g.id), { size: 16 })}</span><span class="ov-go-name ov-need-what">${esc(g.label)}${g.others ? `<span class="ov-need-more"> +${g.others}</span>` : ''}</span><span class="ov-need-n">${needCount(g)}</span>${icon('chevron-right', { size: 14 })}</button>` } });

/** Sent, under revision, accepted or published: the paper is with a journal, and the page leads with that (plan §2, Home page, 2026-10-17). */
const SENT_KINDS = new Set(['submitted', 'status', 'revise', 'revised', 'accepted', 'published']);
const isSubmitted = s => SENT_KINDS.has(submissionSummary(normaliseSubmissions(s.submissions), dateValue(new Date()))?.status?.replace('-desk', '') || '');
/** One thing done lately, on one line (what happened, then when at the row's end). */
const eventName = r => VIEW_NAMES[String(r.view).split(':')[0]] || 'Project';
const eventRow = r => uiRow({ cls: 'ov-event', attrs: { 'data-event': r.view },
  // a timeline: each event a small node on one thin rule, holding the icon of the page it happened on. One line: what happened (words wrap, they are not cut), the page's name in the label
  main: { html: `<button type="button" class="ov-go" aria-label="${esc(`${eventName(r)}: ${r.text}`)}"><span class="ov-event-dot" aria-hidden="true">${icon(viewIcon(r.view), { size: 10 })}</span><span class="ov-go-name">${esc(r.text)}</span></button>`, wrap: true },
  cells: [{ col: 'when', kind: 'text', ch: 12, html: esc(ago(r.at)) }] });

const START_CASE = [
  ['patients', 'patients', 'Enter patient data', 'Observations and outcomes, one row per patient'],
  ['search', 'search', 'Search literature', 'Supporting studies from PubMed, Europe PMC and more'],
];
const START_REVIEW = [
  ['search', 'search', 'Search databases', 'PubMed, Europe PMC and more'],
  ['import-file', 'import', 'Import a reference file', 'RIS, BibTeX, NBIB or EndNote export'],
  ['import-folder', 'folder', 'Add a folder of PDFs', 'Each paper is identified and added as a record'],
];
/** One way to begin an empty project: what it is and what it takes. */
// Drawn as a Needs attention row is (the ring, then the name over its line on one edge), with a neutral ring: a way in, not something outstanding.
const startRow = ([id, ic, name, line]) => uiRow({ cls: 'ov-start-step ov-need', attrs: { 'data-start': id },
  main: { html: `<button type="button" class="ov-go ov-need-go"><span class="ov-st-go ov-need-dot" aria-hidden="true">${icon(ic, { size: 16 })}</span><span class="ov-go-name">${esc(name)}</span>${icon('chevron-right', { size: 14 })}</button>`, detail: [esc(line)] } });
/** Does what a row of the page points at: focus the cell, the run or the paper it names, then open the view. */
async function activate(action, ctx) {
  if (!action) return;
  // the claims to check open their dialog over this page (docs/Evidence_Checks.md, "Entry points")
  if (action.type === 'checks') { (await import('./evidence-check-dialog.mjs')).openQueue(ctx).then(() => refreshOverview(ctx)); return; }
  if (action.type === 'cell') await onPage('extraction', 'focusCell', action.paperId, action.columnId);
  else if (action.type === 'run') await onPage('extraction', 'focusRun', action.paperId, action.templateId);
  else if (action.type === 'paper') await onPage('library', 'focusPaper', action.paperId);
  // The page opens with a notice that says what is wrong there and what to do (lib/arrive.mjs); a row that already opened the first
  // item (a cell, a run, a paper) offers no "Open the first".
  const { fix, ...rest } = action.arrive || {};
  const arrive = action.arrive ? (action.type === 'go' ? action.arrive : rest) : null;
  // 'notes:reading-notes' opens that part of Notes: the shell knows the page, the page knows its parts.
  if (String(action.go).startsWith('notes:')) { await onPage('notes', 'showTab', action.go.slice(6)); ctx.go('notes', { arrive }); return; }
  ctx.go(action.go, { arrive });
}

// an open's first draw takes the last session's progress answers (lib/warm-start.mjs, via the facts module): ~130 ms on Sham
const warmed = (name, s, compute) => factsLib.module()?.warm?.(name, s, compute) ?? compute();
/** What needs a person, and the next step: computed once per change of the project, read by the title bar (page) and the page (render). */
let attentionMemo = { version: -1, value: null, checks: false };
function attentionOf(s) {
  if (attentionMemo.version === getVersion() && attentionMemo.checks === checksKey() && attentionMemo.held === heldNow() && attentionMemo.value) return attentionMemo.value;
  const type = researchType(s), isCase = type.id === 'case-series';
  const next = nextResearchActions(s);
  const visible = new Set(visibleViews(s));
  const open = warmed('unresolved', s, () => unresolved(s)).filter(u => {
    if (!visible.has(u.view)) return false;
    if (isCase && u.text === 'No eligibility criteria') return false;
    if (u.severity === 'block') return true;
    if (u.text === 'Review has no title') return !next.some(a => a.view === 'protocol' && a.text.startsWith('Define '));
    if (u.text === 'No eligibility criteria') return !next.some(a => a.text === 'Define eligibility criteria');
    return true;
  });
  // an agent's protocol change held for the owner, and the owner's edits since the last version (plan W9b: Protocol › Protocol changes)
  if (visible.has('protocol')) open.push(...protocolNeeds(s));
  const done = includedStudies(s);
  for (const n of s.autoSync?.needs || []) open.push({ view: 'changes', text: `${n.title}: ${n.detail}` });
  const conflicts = s.autoSync?.conflicts || [];
  if (conflicts.length) open.push({ view: 'changes', text: `${conflicts.length} ${conflicts.length === 1 ? 'value' : 'values'} edited here and changed in ${conflicts.length === 1 ? 'its file' : 'their files'}: choose which to keep` });
  const submitted = isSubmitted(s);
  const groups = attentionGroups({ next, open, proposals: proposalTotals(s.proposals, done.map(p => p.id)), fullTexts: done.filter(p => !p.pdf).length, checks: checksWaiting(s) });
  const value = { type, next, visible, open, done, groups, submitted, step: nextStep(next, groups) };
  attentionMemo = { version: getVersion(), value, checks: checksKey(), held: heldNow() };
  return value;
}

// The project's risk-of-bias overall rule (.lykos/build.json "checks" "robOverall", lib/rob-overall.mjs), as the Appraisal page reads it: a study
// whose domains are judged and whose overall nobody recorded takes the rule's overall (lib/review-state.mjs studyAppraisal). Read once per folder.
// The last open's rule, per project, is taken before the first draw (prepare): the page is drawn again only when build.json's differs.
const robRules = () => { try { return JSON.parse(localStorage.getItem('lykos.robRule')) || {}; } catch { return {}; } };
let robRuleOf = null, robRuleKey = '', updateMod = null;
const setRule = (r, rule) => r.setProjectChecks({ robOverall: rule }) && (robRuleKey = JSON.stringify(rule ?? null));
const keptRobRule = (id = currentId(), kept = robRules()) => id in kept && import('../lib/rob-overall.mjs').then(r => setRule(r, kept[id]), () => {});
function primeRobRule(ctx) {
  const f = activeFolder(), id = currentId();
  if (!f || robRuleOf === f) return;
  robRuleOf = f;
  Promise.all([import('../lib/printed-data.mjs').then(m => m.buildConf(f)), import('../lib/rob-overall.mjs'), import('../lib/project-update.mjs')]).then(([conf, r, u]) => {
    // the project's registered update (build.json "update"): the cards it covers offer it while stale (lib/project-update.mjs)
    if (robRuleOf === f) { updateMod = u; u.primeUpdate(f, conf, () => refreshOverview(ctx)); }
    const rule = conf?.checks?.robOverall ?? null;
    try { localStorage.setItem('lykos.robRule', JSON.stringify({ ...robRules(), [id]: rule })); } catch { /* read again next open */ }
    if (robRuleOf === f && setRule(r, rule)) refreshOverview(ctx);
  }).catch(() => {});
}

/** Review stages, a card at a time, each read again only when a section it reads has changed (lib/overview-facts.mjs FACT_SECTIONS, cardKeeper;
 * the analyses, certainty and checks cards read most of the project and stay on its version; the analyses input checks take about 20 ms for 48 studies). */
let factsMemo = { key: null, value: null }, cards = null, todayKey = '';
// What the page worked out of a project is let go when it closes (lightness plan L2, problem 7). The attention memo stays on the project's version:
// it reads some forty sections, more than a test bounds, and a stale card is worse than a recomputed one.
onProjectClose(() => { attentionMemo = { version: -1, value: null, checks: false }; factsMemo = { key: null, value: null }; cards = null; shownCtx = null; });
// beside the sections: the day, the checks' state and the robustness rule (read apart from the project), and for the Protocol card the held changes
// the folder holds (lib/protocol-fields.mjs heldNow, read apart from the project too)
// a run stale by write times: its inputs looked up after the paint, once a version; a kept answer let go (29 Nov 2026)
let runChecked = 0, runAt = null;
const refreshOverview = ctx => ctx.rerenderSoon ? ctx.rerenderSoon('overview') : ctx.rerender?.();
function checkRunInputs(s, ctx) {
  const v = getVersion();
  if (runAt?.s === s && runAt.v === v) return;
  runAt = { s, v };
  import('../lib/change-run.mjs').then(m => m.changeInputsInParts(s)).then(i => {
    if (!i || get() !== s || getVersion() !== v) return;
    const f = factsLib.module(); f.forgetWarm('standing'); f.forgetWarm('readiness');
    runChecked += 1; refreshOverview(ctx);
  }, () => {});
}
// the proof checker's reading of Patient data (lib/patient-proof-now.mjs): read from the folder after the paint; readiness is computed
// again when its totals change (a state read earlier by Patient data or Extraction is there at once)
let proofNow = null, proofSig = '';
function patientProofOf(s, ctx) {
  proofNow ??= import('../lib/patient-proof-now.mjs').then(m => { proofNow.m = m; refreshOverview(ctx); }, () => {});
  const t = proofNow.m?.patientProofNow(s, () => refreshOverview(ctx)) || null;
  const sig = t ? `${t.checked}:${proofNow.m.patientProofOpen(t)}` : '';
  if (sig !== proofSig) { proofSig = sig; factsLib.module().forgetWarm('readiness'); }
  return t;
}
const cardsOf = () => cards ??= factsLib.module().cardKeeper(sectionsVersion, getVersion, name => ({ text: `${todayKey}|${checksKey()}|${robRuleKey}${name === 'analyses' ? `|${runChecked}` : ''}`, same: name === 'protocol' ? heldNow() : null }));
const factsKey = s => cardsOf().key(factsLib.module().FACT_CARDS, name => factsLib.module().FACT_SECTIONS[name]?.(s) ?? null);
const factsFresh = (s, today) => { todayKey = today; return !!factsMemo.value && factsLib.module().sameKey(factsMemo.key, factsKey(s)); };
function factsOf(s, today) {
  if (factsFresh(s, today)) return factsMemo.value;
  const value = factsLib.module().standingFactsOf(s, today, cardsOf().keep);
  factsMemo = { key: factsKey(s), value };
  return value;
}

let shownCtx = null;   // the bar's commands open pages: they go through the context of the last render
/**
 * The title bar (lib/topbar.mjs): the page, the research type as its status, Continue to the stage the next step names as the one primary,
 * and More with Registration draft and Protocol (Project settings when the project has no protocol page). Before a project has a type
 * the page is its setup: no commands.
 */
/** Does the project hold an analysis the key results slide reads (docs/Key_Results.md: pooled, time to event)? Presence only: nothing is computed. */
const hasAnalysis = s => !!(s.survival || s.analysis || Object.keys(s.analyses || {}).length);
export function page() {
  const s = get();
  if (!projectMode(s)) return { title: 'New project', actions: [] };
  const { type, step, visible } = attentionOf(s);
  return { title: 'Overview',
    actions: [...(step ? [{ id: 'ov-continue', label: `Continue: ${step.label}`, icon: 'chevron-right', role: 'primary', run: () => shownCtx && activate(step.action, shownCtx) }] : []),
      // the project's confident results as one slide (docs/Key_Results.md): the dialog computes it when opened, never on this page's paint
      ...(hasAnalysis(s) ? [{ id: 'ov-key-results', label: 'Key results', icon: 'confidence', run: () => import('./key-results-dialog.mjs').then(m => m.openKeyResults(shownCtx)) }] : [])],
    overflow: [{ id: 'ov-guide', label: 'Getting started', run: () => shownCtx?.go('guide') }, { id: 'ov-registration', label: 'Registration draft', run: () => shownCtx?.go('protocol:registration') },
      { id: 'ov-edit', label: visible.has('protocol') ? 'Research question' : 'Project settings', run: () => { if (visible.has('protocol')) shownCtx?.go('protocol:question'); else shownCtx?.go('settings:project'); } },   // the protocol's first part, the sidebar's name for it (it opened the part shown last, often Registration)
      { id: 'ov-agents', label: 'Agent work', run: () => shownCtx?.go('agents') }] };
}


export function render(el, ctx) {
  shownCtx = ctx;
  const s = get();
  if (!projectMode(s)) {
    if (setup.ready()) setup.module().render(el, ctx);
    else {
      const slot = document.createElement('div');
      el.replaceChildren(slot);
      setup.ensure().then(m => { if (slot.parentNode === el && !projectMode(get())) m.render(el, ctx); },
        err => { if (slot.parentNode === el) showShellNotice({ id: 'overview-setup', text: err.message, again: true }); });
    }
    return;
  }
  const { type, visible, groups, step } = attentionOf(s);
  const isCase = type.id === 'case-series';
  const isCaseReport = type.id === 'case-report';   // one patient: views/case.mjs draws its part
  const isPrimary = isPrimaryType(type.id);          // a trial, cohort, survey…: its stages, not a pipeline
  const recent = warmed('recent', s, () => recentActivity(s, 25));
  const today = dateValue(new Date());

  const fun = warmed('funnel', s, () => funnel(s));
  const total = fun[0].n || 0;
  // Review stages: a review with records reads its facts (a case series, a case report and a primary study draw their own block)
  const review = !isCaseReport && !isPrimary && !isCase && total > 0;
  const P = review && factsLib.ready() ? factsLib.module() : null;
  if (review) primeRobRule(ctx);
  const openTasks = normaliseTasks(s.todos).filter(t => !t.done);
  const dated = summarizeProject(s, { today, within: 60, limit: 100 }).due.filter(d => d.kind !== 'task');
  const shownRows = homeRows({ tasks: sortTasks(openTasks), dated });

  // readiness before the stages: a stage whose readiness part is open says so (lib/overview-panel.mjs withOpen)
  const kept = P ? factsOf(s, today) : null, patientProof = kept?.evidence?.patients ? patientProofOf(s, ctx) : null;   // lint-cells: not a value entry (the Overview facts)
  const facts = patientProof ? { ...kept, evidence: { ...kept.evidence, patientProof } } : kept;   // lint-cells: not a value entry (the Overview facts)
  const readiness = P ? P.readinessSection(s, facts, `${getVersion()}|${checksKey()}|${runChecked}|${proofSig}`, () => refreshOverview(ctx)) : '';
  if (facts?.analyses?.external?.checking) checkRunInputs(s, ctx);
  const left = isCaseReport ? (caseMod ? caseMod.overviewSection(s) : '') : isPrimary ? studyOverview(stages(s)) : !total && !patientCountOf(s) ? `<section class="ov-flow ov-start" aria-label="Get started">
        ${sectionHead('ov-start-head', isCase ? 'Add your first case' : 'Add your first studies')}
        ${uiList({ id: 'ov-start-list', label: 'Ways to begin', attrs: { 'data-ov-list': '' }, rows: (isCase ? START_CASE : START_REVIEW).map(startRow) })}
      </section>` : isCase ? `<section class="ov-flow ov-case" aria-label="Case series">
        <div class="panel-head"><h2>Case series</h2></div>
        ${rows([['Records', (s.papers || []).length], ['Patients', patientCaseCountOf(s)],
          ['Accepted values', cellCountOf(s)]])}
      </section>` : (() => { const cards = P ? P.stageCards(updateMod?.updateNow() ? { ...facts, update: updateMod.updateNow() } : facts, visible) : [];
        if (updateMod?.updateNow()) updateMod.noteStale(cards.some(c => c.action?.id === 'project-update'));
        // the run: every stage a row on one line, its chart beside its words (lib/overview-panel.mjs)
        return `<div class="ov-main"><section class="ov-flow ov-panel" aria-label="Review stages">
        ${P ? P.runHtml(cards, { next: step, open: P.openReadiness() }) : sectionHead('ov-progress-head', 'Review stages')}
      </section></div>`; })();

  // Two charts over the run (v1 plan, Overview): Patient data by proof status, the survival analysis's patients by group. A chart with
  // nothing to draw is left out; with neither, the row is.
  const chartCard = (id, title, chart, go, goLabel) => chart ? `<section class="ov-chart" aria-label="${title}">
          ${sectionHead(`${id}-head`, title, { status: { id: `${id}-count`, text: chart.status, ch: 14 },
            actions: visible.has(go) ? [{ id: `${id}-open`, label: goLabel, icon: 'open', role: 'quiet', plain: true, attrs: { 'data-go': go } }] : [] })}
          ${chart.html}
        </section>` : '';
  const chartCards = review ? [chartCard('ov-proof', 'Values proven', proofChart(patientProof), 'patients', 'Patient data'),
    chartCard('ov-groups', 'Patients by group', groupChart(s.survival), 'analysis', 'Analysis')].filter(Boolean) : [];
  const charts = chartCards.length ? `<div class="ov-charts" data-n="${chartCards.length}">${chartCards.join('')}</div>` : '';

  // Tasks: what is dated first (a task, a milestone, an ethics or registry date, in date order), then what has no date. A dated item
  // that is not a task has no control to complete it: its check keeps the room, hidden, so the titles stay on one edge.
  const taskRow = t => uiRow({ attrs: { 'data-todo-row': t.id, 'data-tk-state': t.priority === 'high' ? 'high' : false },
    check: { checked: false, label: `Done: ${t.text}`, attrs: { 'data-todo': t.id } },
    main: { html: `<span role="button" tabindex="0" class="tk-text" data-open="${esc(t.id)}" title="${esc(t.text)}">${titleHtml(t.text)}</span>` },
    cells: [{ col: 'due', kind: 'text', ch: 12, html: dueHtml(t, today) }],
    end: uiRowEnd({ more: { label: `More for ${t.text}`, attrs: { 'data-todo-more': t.id } } }) });
  const datedRow = m => uiRow({ attrs: { 'data-dated-row': m.id, 'data-tk-kind': m.kind },
    check: { checked: false, label: `${DATED_KIND[m.kind] || 'Date'}: ${m.text}`, attrs: { 'data-row-blank': true, disabled: true, 'aria-hidden': 'true', tabindex: '-1' } },
    main: { html: `<button type="button" class="tk-text" data-go="${esc(m.view)}" title="${esc(m.text)}"><span class="tk-kind">${esc(DATED_KIND[m.kind] || 'Date')}</span>${esc(m.text)}</button>` },
    cells: [{ col: 'due', kind: 'text', ch: 12, html: dueHtml({ due: m.date }, today) }],
    end: uiRowEnd({ reserve: true }) });
  const taskRows = shownRows.map(r => r.task ? taskRow(r.task) : datedRow(r.dated));
  const tasksSection = `<section class="ov-tasks" aria-label="Tasks">
          ${sectionHead('ov-tasks-head', 'Tasks', { status: { id: 'ov-tasks-count', text: openTasks.length ? `${openTasks.length} open` : '', ch: 8 },
            actions: visible.has('tasks') ? [{ id: 'ov-all-tasks', label: 'All tasks', icon: 'open', role: 'quiet', plain: true, attrs: { 'data-go': 'tasks' } }] : [] })}
          ${uiBar({ kind: 'tools', form: true, id: 'ov-add', cls: 'ov-add', label: 'Add a task',
            filters: [{ type: 'field', id: 'ov-todo', label: 'New task', placeholder: 'Add a task', width: 'flex', attrs: { autocomplete: 'off', spellcheck: 'false' } }] })}
          ${taskRows.length ? uiList({ id: 'ov-todo-list', label: 'Tasks', cols: ['due'], reveal: true, attrs: { 'data-tk-list': true, 'data-tk-wrap': '' }, rows: taskRows }) : ''}
        </section>`;

  const needs = `<section class="ov-needs" aria-label="Needs attention">
          ${sectionHead('ov-needs-head', 'Needs attention', { status: { id: 'ov-needs-count', text: String(groups.length), ch: 3 },
            actions: groups.length > ATTENTION_LIMIT ? [{ id: 'ov-needs-all', label: 'Show all', role: 'quiet', plain: true, pressed: attentionAll }] : [] })}
          ${groups.length ? uiList({ id: 'ov-needs-list', label: 'Needs attention', attrs: { 'data-ov-list': '' }, rows: groups.map((g, i) => i < ATTENTION_LIMIT || attentionAll ? needRow(g) : needRow(g).replace(/^<div /, '<div hidden data-ov-more-row ')) }) : `<div class="ov-clear">${icon('check', { size: 16 })}<span>Nothing outstanding</span></div>`}
        </section>`;
  // Submission readiness for the target journal (lib/overview-panel.mjs, loaded with the stages)
  const history = recent.length ? `<section class="ov-history" aria-label="Recent">
        ${sectionHead('ov-history-head', 'Recent', { actions: recent.length > RECENT_LIMIT ? [{ id: 'ov-history-all', label: 'Show all', role: 'quiet', plain: true, pressed: recentAll }] : [] })}
        ${uiList({ id: 'ov-history-list', label: 'Recent activity', cols: ['when'], attrs: { 'data-ov-list': '' }, rows: recent.map((r, i) => i < RECENT_LIMIT || recentAll ? eventRow(r) : eventRow(r).replace(/^<div /, '<div hidden data-ov-more-row ')) })}
      </section>` : '';
  // A review's run takes the wide column, beside readiness, Needs attention, Tasks and Recent; any other project keeps its block beside Needs attention.
  // A review: the run then Tasks on the left, readiness, Needs attention and Recent on the right; stacked, the order of the areas in research-views.css .ov
  el.innerHTML = `<div class="ov">${review ? `<div class="ov-top">
      <div class="ov-col ov-lead">${charts}${left}${tasksSection}</div>
      <div class="ov-col ov-side">${readiness}${needs}${history}</div>
    </div>` : `
    <div class="ov-top">
      ${left}
      <div class="ov-col ov-side">${needs}</div>
    </div>
    <div class="ov-top ov-row2">
      ${tasksSection}
      ${history ? `<div class="ov-col ov-side">${history}</div>` : ''}
    </div>`}
  </div>`;
  if (isCaseReport) {
    if (caseMod) caseMod.wireOverview(el, ctx);
    else loadCase().then(() => { if (shownCtx === ctx && el.isConnected && el.querySelector('.ov')) refreshOverview(ctx); }, err => console.warn('[case]', err));
  }
  if (review && !factsLib.ready()) factsLib.ensure().then(() => { if (shownCtx === ctx && el.isConnected && el.querySelector('.ov')) refreshOverview(ctx); },
    err => showShellNotice({ id: 'overview-facts', text: err.message, again: true }));
  el.querySelectorAll('[data-share]').forEach(i => i.style.setProperty('--share', i.dataset.share));

  el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => ctx.go(b.dataset.go));
  el.querySelectorAll('[data-start]').forEach(b => b.onclick = () => {
    const k = b.dataset.start;
    if (k === 'import-file') PAGES.library().then(L => L.pick({ accept: L.IMPORT_ACCEPT }, f => L.importRecords(f[0], () => { ctx.rerender(); ctx.refreshCounts(); })));
    else if (k === 'import-folder') PAGES.library().then(L => L.pick({ directory: true }, f => L.importFolder(f, () => { ctx.rerender(); ctx.refreshCounts(); })));
    else ctx.go(k);
  });
  // A row or a stage card is one target, wherever in it the pointer lands; the button inside is the same target for the keyboard.
  const panel = P && el.querySelector('#ov-pipeline');
  if (panel) { P.wireStagePanel(el, ctx, PAGES); P.fitStages(panel); watchWidth(panel, () => P.fitStages(panel), { now: true }); }
  el.querySelector('#ov-next')?.addEventListener('click', () => activate(step.action, ctx));
  P?.wireReadiness(el, ctx);
  el.querySelectorAll('.ov-need[data-need]').forEach(row => row.onclick = () => activate(groups.find(g => g.id === row.dataset.need)?.action, ctx));
  el.querySelectorAll('.ov-event').forEach(row => row.onclick = () => ctx.go(row.dataset.event));
  // Show all unfolds the rows past the first five in place (owner, 2026-10-22: "Show all works very weird"): no repaint, so the rows
  // above, the heading and the page stay where they are; the toggle stays pressed while they show
  for (const [btn, list, flip] of [['#ov-needs-all', '#ov-needs-list', () => attentionAll = !attentionAll], ['#ov-history-all', '#ov-history-list', () => recentAll = !recentAll]])
    el.querySelector(btn)?.addEventListener('click', e => {
      const on = flip();
      [...el.querySelectorAll(`${list} > .ui-row`)].slice(ATTENTION_LIMIT).forEach(r => { r.hidden = !on; });   // both lists show five (RECENT_LIMIT)
      e.currentTarget.setAttribute('aria-pressed', String(on));
    });
  // A pointed-at item that this render no longer shows (resolved, or its count
  // changed) is no longer in focus.
  const shownNow = new Set();
  const point = (sel, kind, text, detail) => el.querySelectorAll(sel).forEach(b => {
    const label = text(b).trim();
    shownNow.add(label);
    const set = () => { pointed = { kind, label, detail: detail(b) }; };
    b.addEventListener('pointerenter', set); b.addEventListener('focusin', set); b.addEventListener('click', set, true);
  });
  point('.ov-st', 'fact', b => b.querySelector('.ov-step-toggle')?.dataset.words || '', b => VIEW_NAMES[b.dataset.stageGo] || '');
  point('.ov-need[data-need]', 'unresolved', b => b.querySelector('.ov-go-name')?.textContent + (b.querySelector('.ui-row-detail')?.textContent ? `: ${b.querySelector('.ui-row-detail').textContent}` : ''),
    b => VIEW_NAMES[String(groups.find(g => g.id === b.dataset.need)?.go).split(':')[0]] || '');
  if (pointed && !shownNow.has(pointed.label)) pointed = null;

  // Tasks. The add field takes Enter; the list is redrawn from the project, so a task added here lands among the undated rows.
  const redo = after => { ctx.refreshCounts?.(); ctx.rerender(); after?.(); };
  const taskById = id => get().todos.find(t => t.id === id);
  el.querySelector('#ov-add').onsubmit = e => {
    e.preventDefault();
    const text = el.querySelector('#ov-todo').value.trim();
    if (!text) return;
    update(x => { x.todos = [...(x.todos || []), makeTask({ text })]; return x; });
    redo(() => el.querySelector('#ov-todo')?.focus());
  };
  el.querySelectorAll('[data-todo-row] [data-todo]').forEach(c => c.onchange = () => {
    update(x => { patchTask(x.todos, c.dataset.todo, { done: c.checked }); return x; });
    redo();
  });
  const openInTasks = async id => { await onPage('tasks', 'focusTask', id); ctx.go('tasks'); };
  el.querySelectorAll('[data-todo-row] [data-open]').forEach(b => { b.onclick = () => openInTasks(b.dataset.open); b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); b.click(); } }; });   // a title of two lines is text with a button's role: a button is one control high
  el.querySelectorAll('[data-todo-more]').forEach(b => b.onclick = () => showMenu(b, [
    { label: 'Open in Tasks', icon: 'open', run: () => openInTasks(b.dataset.todoMore) },
    '-',
    { label: 'Remove', icon: 'trash', danger: true, run: () => { update(x => { x.todos = removeTasks(x.todos, [b.dataset.todoMore]).list; return x; }); redo(); } }], { align: 'end', minWidth: 160 }));
  // A date that is not a task opens the page that holds it: a milestone is on the timeline.
  el.querySelectorAll('[data-dated-row]').forEach(row => {
    const go = row.querySelector('[data-go]');
    if (go) go.onclick = async () => { if (row.dataset.tkKind === 'milestone') await onPage('tasks', 'showMode', 'timeline'); ctx.go(go.dataset.go); };
  });
}
