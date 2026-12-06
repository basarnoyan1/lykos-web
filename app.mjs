import { lib_paging$listPagingScope as listPagingScope } from "./boot.mjs";
import { lib_ui_actions$uiReviewList as uiReviewList, lib_ui_actions$uiBar as uiBar, lib_ui_actions$barEl as barEl, lib_ui_actions$uiNotice as uiNotice, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow, lib_ui_actions$uiRowEnd as uiRowEnd, lib_ui_actions$uiComposer as uiComposer, lib_ui_actions$uiGroup as uiGroup, lib_ui_actions$watchWidth as watchWidth, lib_ui_actions$menuAnchor as toolsAnchor } from "./boot.mjs";
import { lib_bar_fit$cutRows as cutRows, lib_bar_fit$clippedBox as clippedBox, lib_bar_fit$windowQuery as windowQuery, lib_bar_fit$barsFitNow as barsFitNow } from "./boot.mjs";
import { lib_idle$idle as idle } from "./boot.mjs";
import { lib_scroll_hold$noteHold as noteHold, lib_scroll_hold$holdPlace as holdPlace, lib_scroll_hold$notePress as notePress, lib_scroll_hold$heldElement as heldElement, lib_scroll_hold$scrollerOf as scrollerOf, lib_scroll_hold$trackPresses as trackPresses, lib_scroll_hold$pressedNow as pressedNow, lib_scroll_hold$pressedIs as pressedIs, lib_scroll_hold$dropRooms as dropRooms, lib_scroll_hold$placeWithRoom as placeWithRoom } from "./boot.mjs";
import { lib_arrive$arrivalText as arrivalText, lib_arrive$noteStudyLanding as noteStudyLanding } from "./boot.mjs";
import { lib_assist_tools$inspectorControls as inspectorControls, lib_assist_tools$assistToolsSpec as assistToolsSpec, lib_assist_tools$composerTools as composerTools, lib_assist_tools$CHAT_MENU as CHAT_MENU, lib_assist_tools$assistSuggestions as assistSuggestions, lib_assist_tools$assistModelNotice as assistModelNotice, lib_assist_tools$fitWords as fitWords, lib_assist_tools$SESSION_CH as SESSION_CH, lib_assist_tools$readsMenu as readsMenu } from "./boot.mjs";
import { lib_chat_sessions$MODES as MODES, lib_chat_sessions$modeOf as modeOf, lib_chat_sessions$modeLabel as modeLabel, lib_chat_sessions$readsOf as readsOf } from "./boot.mjs";
import { lib_research_ledger$researchRecords as researchRecords, lib_research_ledger$conversationArtifacts as conversationArtifacts } from "./boot.mjs";
import { lib_ui_components$enhancePageUi as enhancePageUi, lib_ui_components$disclosure as disclosure, lib_ui_components$transitionPage as transitionPage, lib_ui_components$pageProgress as pageProgress } from "./boot.mjs";
import { lib_assistant_shell$setAssistantShell as setAssistantShell } from "./boot.mjs";
import { lib_ai_menu$creationRequests as creationRequests } from "./boot.mjs";
import { lib_assist_menu$pageMenu as pageMenu, lib_assist_menu$PROJECT_ASK as PROJECT_ASK, lib_assist_menu$pageHelp as pageHelp } from "./boot.mjs";
import { lib_chat_attach_menu$wireAsk as wireAsk, lib_chat_attach_menu$askFocused as askFocused } from "./boot.mjs";   // "Ask about this": the list, its rows, the gestures and the builders load on the first one
import { lib_chat_conversation$findChatMessages as findChatMessages, lib_chat_conversation$conversationMarkdown as conversationMarkdown } from "./boot.mjs";
import { lib_model_controls$quickModelItems as quickModelItems } from "./boot.mjs";
import { lib_model_effort$effortLabel as effortLabel } from "./boot.mjs";
import { lib_sidebar_reveal$createSidebarReveal as createSidebarReveal } from "./boot.mjs";
import { lib_team_editor$teamMenu as teamMenu } from "./boot.mjs";
// Shell: sidebar navigation, one view at a time, one state store.
import { lib_library_records$applyAvailabilityAudit as applyAvailabilityAudit } from "./boot.mjs";
import { lib_timings$timing as timing } from "./boot.mjs";
import { store$useOnDemand as useOnDemand, store$withSections as withSections, store$subscribe as subscribe, store$get as get, store$getVersion as getVersion, store$sectionsVersion as sectionsVersion, store$onProjectClose as onProjectClose, store$load as load, store$notify as notify, store$useBackend as useBackend, store$whenAbstracts as whenAbstracts, store$whenReady as whenReady, store$startLateAbstracts as startLateAbstracts, store$abstractsLoading as abstractsLoading, store$viewOnly as viewOnly, store$projectLock as projectLock, store$onProjectReplaced as onProjectReplaced, store$projects as projectIdentity, store$update as updateStore, store$closeUndoStep as closeUndoStep, store$projectGeneration as projectGeneration, store$inUpdate as inUpdate, store$saveNow as saveNow } from "./boot.mjs";
import { lib_cells$patientCountOf as patientCountOf } from "./boot.mjs";
import { lib_review_studies$followStore as followStore } from "./boot.mjs";
import { lib_navigation$restoreNavigation as restoreNavigation, lib_navigation$rememberNavigation as rememberNavigation, lib_navigation$arrivesFresh as arrivesFresh } from "./boot.mjs";
import { lib_listpane$createList as createList, lib_listpane$panePages as panePages } from "./boot.mjs";
import { lib_aid_core$$ns as aid } from "./boot.mjs";   // lib/aid.mjs (the registry, the proposals and their drawing) loads with the first use: aid.aidNow() once aid.aidReady()
import { lib_jobs$reconcile as reconcileJobs, lib_jobs$run as runJob, lib_jobs$running as runningJobs, lib_jobs$onProgress as onJobProgress, lib_jobs$onChange as onJobChange } from "./boot.mjs";
import { lib_projects$$ns as projects } from "./boot.mjs";
import { lib_menu$showMenu as showMenu, lib_menu$onMenuOpen as onMenuOpen, lib_menu$closeMenu as closeMenu } from "./boot.mjs";
import { lib_topbar$createTopbar as createTopbar, lib_topbar$pageOf as pageOf } from "./boot.mjs";
import { lib_dialog$confirmAsk as confirmAsk, lib_dialog$ask as ask } from "./boot.mjs";
import { lib_shell_notice$showShellNotice as showShellNotice } from "./boot.mjs";
import { lib_download_progress$onDownloadProgress as onDownloadProgress } from "./boot.mjs";   // lib/paper-download.mjs loads with the first page or study that downloads
import { lib_icons$icon as icon } from "./boot.mjs";
import { lib_identify_pending$pending as pendingIdentification, lib_identify_pending$onProgress as onIdentify } from "./boot.mjs";   // lib/identify.mjs loads when a record needs identifying
import { lib_fsys$canOpenFolders as canOpenFolders } from "./boot.mjs";
import { lib_native$inDesktop as inDesktop, lib_native$installLinkRouting as installLinkRouting, lib_native$takeInboxNative as takeInboxNative, lib_native$libraryRecoveryNative as libraryRecoveryNative, lib_native$libraryAuditNative as libraryAuditNative } from "./boot.mjs";
import { lib_screen$decide as screenDecide } from "./boot.mjs";
import { lib_rules_key$criteriaAt as criteriaAt } from "./boot.mjs";
import { lib_fields$setAnchoredValue as setAnchoredValue } from "./boot.mjs";
import { lib_bib_names$familyName as familyName } from "./boot.mjs";
import { lib_limiter$onStatus as onRegistryStatus, lib_limiter$applyRates as applyRates } from "./boot.mjs";
import { lib_assistant$$ns as assistant } from "./boot.mjs";
import { lib_assistant_status$elapsedLabel as elapsedLabel, lib_assistant_status$visibleActivity as visibleActivity } from "./boot.mjs";
import { lib_ai_profile$configured as modelConfigured, lib_ai_profile$shortModel as shortModel, lib_ai_profile$isJev as isJev, lib_ai_profile$assertRoute as assertRoute, lib_ai_profile$declare as declare } from "./boot.mjs";
import { lib_agent_load$reconcileRunsIfAny as reconcileRunsIfAny } from "./boot.mjs";   // lib/agent.mjs loads when a table run was left running
import { lib_html$esc as esc, lib_html$emptyState as emptyState } from "./boot.mjs";
import { lib_actions$addTodo as addTodo } from "./boot.mjs";
import { lib_dates$ago as agoText, lib_dates$num as num, lib_dates$plural as plural } from "./boot.mjs";
import { lib_shell_note$setNote as setNote, lib_shell_note$noteOf as noteOf, lib_shell_note$allNotes as allNotes, lib_shell_note$onNotes as onNotes } from "./boot.mjs";
import { lib_manuscript$blankBlock as blankBlock } from "./boot.mjs";
import { lib_app_menu$windowMode as windowMode, lib_app_menu$syncChrome as syncChrome, lib_app_menu$notifyDone as notifyDone } from "./boot.mjs";
// lib/project-memory.mjs (the palette's project search, 8 modules) loads with the first search
import { lib_chat_cites$replyHtml as replyHtml } from "./boot.mjs";
// the rasteriser (lib/figure-draw.mjs, with the figure style) loads with the first picture asked for
const svgToPng = async svg => (await import('./lib/figure-draw.mjs')).svgToPng(svg);   // as lib/project-folder.mjs offered it: no options
import { lib_save$saveFile as saveFile } from "./boot.mjs";
import { lib_search_library$libraryIndex as libraryIndex, lib_search_library$addMainRecords as addMainRecords } from "./boot.mjs";
import "./boot.mjs";   // every <select> opens the app's menu
import "./boot.mjs";
import { lib_workflow$visibleViews as visibleViews, lib_workflow$projectName as projectName, lib_workflow$projectMode as projectMode, lib_workflow$researchType as researchType } from "./boot.mjs";

/**
 * Records written by earlier builds: a label taken from the first token of the
 * author string ("Sang-Bong 2007"), and a registry match that named no author
 * (a dictionary entry). Labels are re-derived; the matches go back to the
 * identification queue. Nothing here touches a record a person edited.
 */
// Read before written: an update saved the project on every open (28 Oct 2026, "Aygun 2017" made "Aygün 2017").
const namedPaper = p => (p.authors || []).some(a => String(a || '').trim());
const unnamedMatch = p => !namedPaper(p) && p.pdf && (p.doi || p.identified === 'registry' || /^Study \d{4}$/.test(p.label || ''));
// accents or case alone: the person's own spelling
const plain = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function relabel(p) {
  const first = (p.authors || []).find(a => String(a || '').trim());
  if (!first || !/^\S+ \d{4}$/.test(p.label || '')) return null;
  const want = `${familyName(first)} ${p.year}`.trim();
  return want !== p.label && plain(want) !== plain(p.label) ? want : null;
}
function repairRecords() {
  if (!(get().papers || []).some(p => unnamedMatch(p) || relabel(p))) return;
  let n = 0;
  updateStore(s => {
    for (const p of s.papers || []) {
      if (unnamedMatch(p)) {
        p.identified = null; p.unidentified = true; p.doi = ''; p.source = 'file'; p.journal = ''; p.year = '';
        const t = p.title && !/^(?:[\w.-]*\d[\w.-]*|[\w-]+(?:_[\w-]+)+|.*\.pdf)$/i.test(p.title) ? p.title : '';
        p.label = t ? t.split(/\s+/).slice(0, 3).join(' ') : (p.pdfName || p.label || '').replace(/\.pdf$/i, '').slice(0, 40); n++;
      }
      const want = relabel(p);
      if (want) { p.label = want; n++; }
    }
    return n ? s : null;
  });
}

// Tooltips are the app's (lib/tooltips.mjs): compact controls keep their names and shortcut help, fully labelled rows lose
// redundant ones, clipped text keeps its full wording, and the tooltip is placed beside its control, never over it or a neighbour. Wired
// once the first view is on screen (below) or at the first pointer over the window, whichever is first; until then a title is the system's.
let tipsWired = false;
function wireTips() {
  if (tipsWired) return;
  tipsWired = true; document.removeEventListener('pointerover', wireTips, true);
  import('./lib/tooltips.mjs').then(m => m.wireTooltips({ clippedText: clippedBox }), err => { tipsWired = false; console.warn('[tooltips]', err.message); });
}
document.addEventListener('pointerover', wireTips, true);
// In the packaged app a web link cannot open inside the window: it goes to the Lykos browser (or, when the person chose that, the
// system browser) through openLink; a modifier-click goes to the system browser. In a browser tab links keep their default.
installLinkRouting();
import { views_registry$REGISTRY as REGISTRY, views_registry$RAIL_COUNTS as RAIL_COUNTS } from "./boot.mjs";
import { lib_review_counts$reviewCounts as reviewCounts } from "./boot.mjs";   // the name, icon and badge of every page, so the rail draws before a page is loaded
import { lib_batch_present$batchPresent as batchPresent } from "./boot.mjs";   // views/batch-control.mjs and batch-proposals.mjs load when a batch has left something (batchOf)
import { lib_model_settings$$ns as settings } from "./boot.mjs";   // the model profiles; the Settings page itself loads when opened (viewOf)
import { lib_explorer_mount$onExplorerLoaded as onExplorerLoaded } from "./boot.mjs";   // views/explorer.mjs (the file tree, a sidebar pane) loads with the Files tab, the palette's files, or the Files page

import { lib_flow_load$runDueFlowsIfAny as runDueFlowsIfAny, lib_flow_load$reconcileFlowRunsIfAny as reconcileFlowRunsIfAny, lib_flow_load$flowsScheduled as flowsScheduled } from "./boot.mjs";   // lib/flow-runner.mjs loads when a run is open or a schedule is on
import { lib_figure_watch$applyFigureResults as applyFigureResults, lib_figure_watch$onFigureNeeds as onFigureNeeds, lib_figure_watch$firstPassSettled as firstPassSettled } from "./boot.mjs";   // figure checks on the Overview (plan §4.15c)
// the web view's garbage, collected once the page is quiet (desktop only, src-tauri mac.rs release_memory)
const releaseSoon = () => { if (window.__TAURI_INTERNALS__) import('./lib/memory-release.mjs').then(m => m.releaseSoon(), () => {}); };
import { lib_lazy$lazyModule as lazyModule } from "./boot.mjs";
import { lib_progress_gate$checksNeeded as checksNeeded, lib_progress_gate$ensureChecks as ensureChecks, lib_progress_gate$checks as progressChecks, lib_progress_gate$analysisChecks as analysisChecks, lib_progress_gate$prismaCounts as prismaCounts } from "./boot.mjs";   // the manuscript findings and the reporting checklist load with a project that has them
import { lib_notifications$notify as addNotice } from "./boot.mjs";
import { lib_chatgpt$openChatGptUsage as openChatGptUsage } from "./boot.mjs";
import { lib_app_settings$loadAppSettings as loadAppSettings, lib_app_settings$onAppSettings as onAppSettings } from "./boot.mjs";
import { shell_status$wireStatus as wireStatus } from "./boot.mjs";
import { shell_palette$wirePalette as wirePalette, shell_palette$palette as palette } from "./boot.mjs";
import { shell_keys$wireKeys as wireKeys, shell_keys$TYPING as TYPING, shell_keys$travelUndo as travelUndo, shell_keys$toggleShortcuts as toggleShortcuts, shell_keys$togglePalette as togglePalette, shell_keys$toggleChat as toggleChat, shell_keys$toggleFiles as toggleFiles } from "./boot.mjs";
import { shell_menu_bar$wireMenuBar as wireMenuBar, shell_menu_bar$menuCommand as menuCommand, shell_menu_bar$quitApp as quitApp, shell_menu_bar$syncWindowDoc as syncWindowDoc, shell_menu_bar$showStart as showStart, shell_menu_bar$changeLock as changeLock } from "./boot.mjs";
followStore({ get, version: getVersion, updating: inUpdate, sections: sectionsVersion });   // the review's memos, kept by the sections each reads (lib/review-studies.mjs perVersion)
prismaCounts.ensure().then(m => m.followVersion(getVersion), () => {});   // the PRISMA flow, once per project version (loaded apart: not on the startup path; lib/progress-gate.mjs)
/** Panes the review matrix lists beside the views: a document opens beside whatever you are doing, so it is not navigated to (tools/ui-review-matrix.mjs). */
export const PANES = { reader: () => import('./views/reader.mjs') };
// The reader (PDF.js, regions, notes) loads when the first document opens, not with the shell. Until then it holds nothing to ask.
let readerMod = null, readerSeq = 0, documentOpener = null;
const reader = {
  mount: (el, c) => readerMod.mount(el, c),
  unmount: () => readerMod?.unmount?.(),
  reflow: () => readerMod?.reflow?.(),
  focus: () => readerMod?.focus?.() ?? null,
  context: () => readerMod?.context?.() ?? null,
  inspect: () => readerMod?.inspect?.() ?? [],
};
/** Every page, loaded on first use (plan: footprint Task 6). The keys keep the rail's order; `tools/ui-review-matrix.mjs` and `app/lint-src.mjs` read this declaration. */
const LOAD = {
  advancedAnalysis: () => import('./views/advanced-analysis.mjs'),
  trialOperations: () => import('./views/trial-operations.mjs'),
  imaging: () => import('./views/imaging.mjs'),
  workflows: () => import('./views/workflows.mjs'),
  tasks: () => import('./views/tasks.mjs'),
  dashboard: () => import('./views/dashboard.mjs'),
  guide: () => import('./views/guide.mjs'),
  notes: () => import('./views/notes.mjs'),
  changes: () => import('./views/changes.mjs'),
  notifications: () => import('./views/notifications.mjs'),
  overview: () => import('./views/overview.mjs'),
  case: () => import('./views/case.mjs'),
  syntheses: () => import('./views/syntheses.mjs'),
  protocol: () => import('./views/protocol.mjs'),
  search: () => import('./views/search.mjs'),
  library: () => import('./views/library.mjs'),
  screening: () => import('./views/screening.mjs'),
  extraction: () => import('./views/extraction.mjs'),
  patients: () => import('./views/patients.mjs'),
  ourCases: () => import('./views/our-cases.mjs'),
  datasets: () => import('./views/datasets.mjs'),
  coding: () => import('./views/coding.mjs'),
  appraisal: () => import('./views/appraisal.mjs'),
  analysis: () => import('./views/analysis.mjs'),
  dta: () => import('./views/dta.mjs'),
  umbrella: () => import('./views/umbrella.mjs'),
  synthesis: () => import('./views/synthesis.mjs'),
  nma: () => import('./views/nma.mjs'),
  certainty: () => import('./views/certainty.mjs'),
  confidence: () => import('./views/confidence.mjs'),
  manuscript: () => import('./views/manuscript.mjs'),
  outputs: () => import('./views/outputs.mjs'),
  reporting: () => import('./views/reporting.mjs'),
  submissions: () => import('./views/submissions.mjs'),
  settings: () => import('./views/settings.mjs'),
  files: () => import('./views/files.mjs'),
  folder: () => import('./views/folder.mjs'),
  agents: () => import('./views/agents.mjs'),
};
/** The pages whose module is here: Settings is part of the shell (the model and profile lookups), the rest, the Overview included, arrive through `viewOf`. A page being on screen is always in it. */
const decisionModel = lazyModule(() => import('./lib/jev.mjs'), 'the decision model');
const paperRunUi = lazyModule(() => import('./lib/paper-run-ui.mjs'), 'the paper run');   // its card over the composer, while a run is live   // a protocol file re-derives verdicts or asks for a fresh pass
const paging = lazyModule(() => import('./lib/paged-list.mjs'), 'the pager');
const projectBackup = lazyModule(() => import('./lib/project-backup.mjs'), 'the project backup');   // loads when a backup is asked for
const projectMemory = lazyModule(() => import('./lib/project-memory.mjs'), 'the project search');   // the palette's project search
const identifier = lazyModule(() => import('./lib/identify.mjs'), 'the paper identifier');   // runs when a record needs identifying
// Loaded on first use; a failed load is said where the action reports (footprint Task 6).
const handoffs = lazyModule(() => import('./lib/handoff-absorb.mjs'), 'the task hand-offs');   // tasks another project sent to this one's inbox
const referenceEditor = lazyModule(() => import('./lib/reference-editor.mjs'), 'the reference editor');
const screeningImport = lazyModule(() => import('./lib/screening-batch.mjs'), 'the screening import');
const taskSuggest = lazyModule(() => import('./lib/task-suggest.mjs'), 'the task suggestions');
const chatHistory = lazyModule(() => import('./lib/chat-history-panel.mjs'), 'the chat history');
const chatBudget = lazyModule(() => import('./lib/chat-budget.mjs'), 'the chat budget');
const runPreview = lazyModule(() => import('./lib/run-preview.mjs'), 'the run preview');
const scheduled = lazyModule(() => import('./lib/schedule.mjs'), 'the scheduled searches');
const searchRun = lazyModule(() => import('./lib/search-run.mjs'), 'the search runs');
const proposals = lazyModule(() => import('./lib/proposals.mjs'), 'the value proposals');
/** Closes the chat history if it was ever opened: until it loads there is nothing to close. */
const closeChatHistory = () => chatHistory.module()?.closeChatHistory();
const explorer = lazyModule(() => import('./views/explorer.mjs'), 'the file tree');   // mounted by the callback registered in wireProjects when it arrives (lib/explorer-mount.mjs)
const studyPanel = lazyModule(() => import('./lib/study.mjs'), 'the study panel');   // opens with the first study named in a table
const rowSources = lazyModule(() => import('./lib/row-sources.mjs'), 'the row sources');
const commentsPane = lazyModule(() => import('./views/comments-pane.mjs'), 'comments');   // the Details pane's comments and mentions
/** Opens a study's record beside the page (lib/study.mjs loads with the first one); a failed load is said in the subtitle. */
const openStudy = (...args) => studyPanel.ensure().then(m => m.openStudy(...args), err => { subtitle.textContent = err.message; });
/** What a chat answer carries besides text (lib/chat-answers.mjs) loads with the first answer that holds blocks, or the first button that needs it. */
const chatAnswers = lazyModule(() => import('./lib/chat-answers.mjs'), 'the answer tables and downloads');
const chatPapers = lazyModule(() => import('./lib/chat-papers.mjs'), 'the paper cards');
const turnUi = lazyModule(() => import('./lib/assist-turn-ui.mjs'), 'the review of changes');
const attachPick = lazyModule(() => import('./lib/chat-attach-pick.mjs'), 'the attach menu');
const msHandle = lazyModule(() => import('./lib/manuscript-handle.mjs'), 'the writing handle');
let answersWake = false;
function wakeAnswers() {
  if (answersWake || chatAnswers.ready()) return;
  answersWake = true;
  chatAnswers.ensure().then(() => { answersWake = false; if (assistOpen()) drawAssist(); }, err => { answersWake = false; subtitle.textContent = err.message; });
}
/** Resolves once the answers' code is here when these turns carry a deliverable (their text is read from it). */
const answersFor = turns => turns.some(t => t.blocks?.length) ? chatAnswers.ensure() : null;
const VIEWS = {};
const pendingViews = new Map();
const viewOf = k => VIEWS[k] ? Promise.resolve(VIEWS[k]) : (pendingViews.get(k) || pendingViews.set(k, LOAD[k]().then(async m => { await m.prepare?.(get()); pendingViews.delete(k); return (VIEWS[k] = m); }, err => { pendingViews.delete(k); throw err; })).get(k));
// Papers' first section is named Literature, as its page is: its own first tool is Search (owner, 6 Dec 2026: two different things named Search side by side).
// The left panel (Lykos v1 plan, accepted by the owner 5 Dec 2026: "ok i guess it looks cool"): six rows, each a place that holds one or
// more pages as its sections; the sections are a switch in the title bar. Routes are unchanged, so deep links, search and the View menu's
// keys still open each page. A row shows when the project lists any of its sections; it opens the section chosen there last (else its first).
// The project's other pages (Tasks, Notes, Changes, All projects) are reached from Overview, the project menu and the command bar.
const ROWS = [
  { id: 'overview',   title: 'Overview',           icon: 'home',       sections: [['overview', 'Overview'], ['protocol', 'Protocol'], ['trialOperations', 'Trial operations']] },
  { id: 'papers',     title: 'Papers',             icon: 'library',    sections: [['search', 'Literature'], ['screening', 'Screening'], ['library', 'Library'], ['extraction', 'Extraction'], ['coding', 'Coding'], ['appraisal', 'Appraisal']] },
  { id: 'patients',   title: 'Patients',           icon: 'patients',   sections: [['patients', 'Patients'], ['case', 'Case'], ['ourCases', 'Case'], ['datasets', 'Datasets'], ['imaging', 'Imaging']] },
  { id: 'analysis',   title: 'Analysis',           icon: 'analysis',   sections: [['analysis', 'Analyses'], ['dta', 'Analyses'], ['umbrella', 'Analyses'], ['nma', 'Analyses'], ['synthesis', 'Synthesis'], ['syntheses', 'Explorer'], ['advancedAnalysis', 'Advanced'], ['certainty', 'Certainty'], ['confidence', 'Confidence']] },
  { id: 'outputs',    title: 'Tables and figures', icon: 'outputs',    sections: [['outputs', 'Tables and figures']] },
  { id: 'manuscript', title: 'Manuscript',         icon: 'manuscript', sections: [['manuscript', 'Manuscript'], ['reporting', 'Reporting'], ['submissions', 'Submission']] },
];
const ROW_OF = new Map(ROWS.flatMap(r => r.sections.map(([k]) => [k, r])));
const FOOTER = ['notifications', 'settings'];   // the foot: the Assistant with its label, then Notifications and Settings as icons
const order = () => visibleViews(get());
/** A row's sections the project lists, in the row's order (a page open outside them, from a saved result, is kept as one). */
const rowSections = (row, keys, open = null) => row.sections.filter(([k]) => keys.includes(k) || k === open);
/** The route that stands for a row in the panel: its first listed section. Every page of a row marks that row current. */
const railOwner = (key, keys) => { const row = ROW_OF.get(key); return row ? rowSections(row, keys)[0]?.[0] ?? key : key; };
// The section each row opened last; before any choice, Analysis opens the explorer when it holds the review's pooled estimates (change
// syntheses), since the Analyses section then opens on the cited run's list of section names (ergonomics review, 28 Nov 2026).
const rowChosen = new Map();
const rowLanding = (row, keys) => {
  const kept = rowChosen.get(row.id);
  if (kept && keys.includes(kept)) return kept;
  if (row.id === 'analysis' && keys.includes('syntheses') && get()?.synthesis?.change) return 'syntheses';
  if (row.id === 'patients' && keys.includes('datasets') && !holdsPatients()) return 'datasets';   // the place is named Datasets: it opens there
  return rowSections(row, keys)[0]?.[0];
};
const railGo = k => { const row = ROW_OF.get(k), keys = order(); go(row && ROW_OF.get(currentKey) !== row ? rowLanding(row, keys) || k : k, { fromNavigation: true }); };
const rowOpened = new Set();   // the sections opened in this project (rowSection)
const analysisRoutes = new Set(ROWS.flatMap(r => r.sections.map(([k]) => k)));   // every section route, for restoring the last page
/** The switch among a row's sections: the title bar's view switch (two to five peers) when the page has none of its own, else a menu. */
function rowSection(key, keys) {
  const row = ROW_OF.get(key);
  if (!row) return null;
  // a section opened outside the project's list (from a saved result) stays a peer while the project is open, so leaving it for a sibling
  // does not take a peer out of the switch and move the rest (owner, 6 Dec 2026: the top bar must not change under the pointer)
  rowOpened.add(key);
  const listed = keys || order(), choices = row.sections.filter(([k]) => listed.includes(k) || rowOpened.has(k));
  if (choices.length < 2) return null;
  const pick = route => { rowChosen.set(row.id, route); if (route !== currentKey) go(route, { fromNavigation: true }); };
  return {
    view: choices.length <= 5 ? { id: 'row-section', label: placeTitle(row), attr: 'data-row-section', value: key, items: choices, run: pick } : null,
    act: { id: 'row-section-menu', label: `${placeTitle(row)} section`, icon: 'layers', role: 'quiet', menu: true,
      attrs: { 'data-row-section-menu': key, 'data-row-routes': choices.map(([route]) => route).join(' ') },
      run: anchor => showMenu(anchor, choices.map(([route, label]) => ({ label, checked: route === key, run: () => pick(route) })), { focusChecked: true }) },
    items: choices.map(([route, label]) => ({ id: `row-section-${route}`, label, kind: 'toggle', checked: route === key, run: () => pick(route) })),
  };
}
// The views as the rail lists them, which is what ⌘1…⌘9 and the View menu count.
const railKeys = () => { const keys = order(); return ROWS.map(r => rowSections(r, keys)[0]?.[0]).filter(Boolean); };

const nav = document.getElementById('nav');
// Compact the page list before scrolling it. Assistant and Settings remain
// outside the scroll area, pinned to the bottom at every rail height.
// The list ends on a whole row, and rows snap to its top edge when scrolling.
const navCue = () => nav.classList.toggle('more-below', nav.scrollHeight - nav.scrollTop > nav.clientHeight + 2);
const sideEl = document.querySelector('body > aside');
// The Workspace/Files switch is pinned: a short window compacts the list and then scrolls it, and never folds the switch away.
// The engine's rows fit (bar-fit.mjs cutRows) cuts it at a whole row whenever the sidebar or the list changes size.
const cutNav = () => { cutRows(nav, 'button[data-k], .group'); navCue(); };
// (the sidebar's width also tells the window chrome where the sidebar ends: syncChrome)
watchWidth(sideEl, () => { cutNav(); syncChrome(); }, { rows: true, now: true });
nav.addEventListener('scroll', navCue, {passive:true});
watchWidth(nav, navCue, { rows: true, now: true });
document.getElementById('side-toggle').innerHTML = icon('navigation');
const view = document.getElementById('view');
const viewPaging = listPagingScope(view, () => paint(currentKey));
// The title bar is one head bar the shell owns and the head of every page (lib/topbar.mjs): each view declares its page (title, status, view
// switch, Back, actions), the engine folds what does not fit into More, and the bar never adds a row. The title is always drawn (TOPBAR R2).
const topbar = createTopbar({
  slot: document.getElementById('topbar-slot'),
  onBack: () => backToList(), onInspector: () => toggleInspector(), onAid: anchor => aidMenu(anchor),
  onAidDown: () => { heldSelection = selectedContextText(); },
  onWork: anchor => { workList().then(m => m.openWorkList(anchor, { extras: workExtras, onExtra: runWorkExtra,
    onModel: a => bottomModelMenu(a), onUsage: a => shellState.planUsageMenu?.(a) })); },
  // More's Model, with nothing running: the model's menu itself, the chat model's line (today's spend) on its first row
  onModel: anchor => { workList().then(m => m.modelLine()).then(line => bottomModelMenu(anchor, line), () => bottomModelMenu(anchor)); },
  // Saved, at the title bar's end (plan v1: no status bar): its menu is shell/status.mjs saveMenu
  onSave: anchor => { shellState.saveMenu?.(anchor); },
});
const subtitle = topbar.message;
// The work in progress (plan v1): the title bar's work slot names the newest job, its step and its time, and the foot's Assistant turns
// while a chat works. The list module loads with the first job, so a window with nothing running reads none of it.
let workListMod = null, workTimer = 0;
const workList = () => (workListMod ||= import('./lib/work-list.mjs'));
// What runs besides the jobs, as rows of data (plan v1: no status bar; these were the status bar's parts): the agents at work in the folder
// (lib/agent-card.mjs, its card opens from the row), an extraction that stopped (Resume, Dismiss), and the shell's notes (lib/shell-note.mjs:
// papers being identified, analyses updated, the folder being read).
let batchMod = null, batchLoading = null;   // views/batch-*.mjs once loaded (batchLoad, below); declared here, the first paintWork reads it
let agentItem = null, agentCard = null;   // lib/agent-card.mjs's item and card, set by shell/menu-bar.mjs once it has them
function workExtras() {
  const out = [], a = agentItem;
  if (a?.text) out.push({ key: 'agents', title: a.text, acts: [{ id: 'open', label: 'Open' }] });
  const again = runningJobs().length ? null : batchOf()?.resumableBatch(get()) ?? null;
  if (again) out.push({ key: 'batch', title: 'Extraction stopped', step: again.left ? plural(again.left, 'study', 'studies') + ' left' : `${again.carried} to check`, acts: [{ id: 'resume', label: 'Resume' }, { id: 'dismiss', label: 'Dismiss' }] });
  for (const n of allNotes()) out.push({ key: n.key, title: n.text });
  return out;
}
function runWorkExtra(key, act, anchor) {
  if (key === 'agents') agentCard?.toggle();
  else if (key === 'batch') batchLoad().then(m => { if (act === 'resume') m.resumeBatch(ctx); else { m.dismissBatch(); paintWork(); } }, batchFailed);
}
function paintWork() {
  const r = runningJobs();
  document.getElementById('assist-toggle')?.toggleAttribute('data-running', r.some(j => j.threadId));
  if (!r.length) {
    clearInterval(workTimer); workTimer = 0;
    const x = workExtras();
    topbar.setWork(x.length ? [x[0].step ? `${x[0].title}, ${x[0].step}` : x[0].title, x.length > 1 ? `${x.length - 1} more` : ''].filter(Boolean).join(', ') : '');
    return;
  }
  workList().then(m => {
    const items = m.workItems(runningJobs()); if (!items.length) { topbar.setWork(''); return; }
    const w = items[0], more = items.length - 1 + workExtras().length;
    // "Assistant (0:42): reading Brat 1998, p. 3, 1 more" (plan v1): the clock beside the name, before the step, so a narrow slot cuts the step, not the
    // time; the step continues the name, so its capital goes unless it starts a name or acronym
    const step = w.step && /^\p{Lu}\p{Ll}/u.test(w.step) && !/^\p{Lu}\p{Ll}+ \d{4}\b/u.test(w.step) ? w.step[0].toLowerCase() + w.step.slice(1) : w.step;
    topbar.setWork([`${w.title}${w.time ? ` (${w.time})` : ''}${step ? `: ${step}` : ''}`, more ? `${more} more` : ''].filter(Boolean).join(', '));
  });
  if (!workTimer) workTimer = setInterval(paintWork, 1000);
}
onJobProgress(paintWork); onJobChange(paintWork); onNotes(paintWork);

// Restore the last valid page after its project has finished loading.
let currentKey = 'overview';
let navigationProject = null; // Keep pagehide bound to the project this page loaded.
let keyHandler = null;
// Set once the menu bar is wired (below); the sidebar and views call it as they change.
let menuSync = () => {};
let startOpen = false;   // the start screen stands in for the workspace

// The sidebar collapses to a rail on request, not only when the window is
// narrow. The choice is per machine, so it lives beside the theme.
// a tab's Back steps back in the app (lib/nav-history.mjs)
let navHistory = null, drawerShown = false; if (!inDesktop()) import('./lib/nav-history.mjs').then(m => { navHistory = m; });
const SIDE_KEY = 'lykos.side';
const toggleSide = () => document.getElementById('side-toggle').onclick();
const narrow = windowQuery('(max-width: 980px)');
const compactSide = windowQuery('(max-width: 600px), (max-height: 440px)');
let sideChoice = 'full';
try { sideChoice = localStorage.getItem(SIDE_KEY) || 'full'; } catch {}
// Narrow, there is no room for the full sidebar beside the work, so it opens
// as a drawer over it instead: the rail keeps its place (nothing beneath moves),
// the work is dimmed, and choosing a view, Escape or the dimmed work closes it.
let drawer = false, sidePeek = false, drawerVisit = 0;
const sidebar = document.querySelector('body > aside');
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
const sidebarReveal=createSidebarReveal({
  eligible:()=>document.documentElement.dataset.side==='rail'&&!compactSide.matches&&!document.querySelector('.menu'),
  held:()=>sidebar.matches(':hover')||!!sidebar.querySelector(':focus-visible')||!!document.querySelector('.menu'),
  reducedMotion:()=>motionPreference.matches,
  onChange:phase=>{
    sidePeek=phase!=='closed';
    document.documentElement.toggleAttribute('data-side-peek',sidePeek);
    if(sidePeek)document.documentElement.dataset.sideReveal=phase;else delete document.documentElement.dataset.sideReveal;
    document.getElementById('side-toggle')?.setAttribute('aria-expanded',String(sidePeek||document.documentElement.dataset.side==='drawer'||!document.documentElement.dataset.side));
  }
});
const clearPeekTimers=()=>sidebarReveal.close();
sidebar.addEventListener('pointerenter',e=>sidebarReveal.enter(e.pointerType));
sidebar.addEventListener('pointerleave',()=>sidebarReveal.leave());
sidebar.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))sidebarReveal.focus();});
sidebar.addEventListener('focusout',()=>sidebarReveal.leave());
addEventListener('blur',()=>sidebarReveal.close());
document.addEventListener('visibilitychange',()=>{if(document.hidden)sidebarReveal.close();});
const applySide = () => {
  if (!narrow.matches && !compactSide.matches) drawer = false;
  const mode = drawer ? 'drawer' : narrow.matches || compactSide.matches || sideChoice === 'rail' ? 'rail' : 'full';
  if ((mode === 'drawer') !== drawerShown) {
    drawerShown = !drawerShown;
    if (drawerShown) navHistory?.step('drawer', closeDrawer);
    else { drawerVisit++; navHistory?.drop('drawer'); }
  }
  if (mode === 'full') delete document.documentElement.dataset.side;
  else document.documentElement.dataset.side = mode;
  document.documentElement.toggleAttribute('data-side-peek', sidePeek && mode === 'rail');
  document.documentElement.toggleAttribute('data-side-compact', compactSide.matches);
  navTitles();
  const toggle = document.getElementById('side-toggle');
  const topbar = document.querySelector('main > .topbar');
  const brand = sidebar.querySelector('.brand');
  const menuOnly = compactSide.matches && !drawer;
  // The desktop rail's toggle sits beside the traffic lights, outside the
  // sidebar. Keep it outside the hover reveal's clipping and hit-test region.
  const detachedRail = document.documentElement.dataset.shell === 'desktop' && mode === 'rail' && !menuOnly;
  const toggleParent = menuOnly ? topbar : detachedRail ? document.body : brand;
  const keepFocus = document.activeElement === toggle || (menuOnly && sidebar.contains(document.activeElement));
  if (toggle.parentElement !== toggleParent) {
    if (menuOnly || detachedRail) toggleParent.prepend(toggle); else toggleParent.append(toggle);
  }
  if (keepFocus) toggle.focus({ preventScroll: true });
  sidebar.inert = menuOnly;
  if (menuOnly) sidebar.setAttribute('aria-hidden', 'true'); else sidebar.removeAttribute('aria-hidden');
  toggle?.setAttribute('aria-label', menuOnly ? 'Open navigation' : mode === 'full' || mode === 'drawer' ? 'Collapse sidebar' : 'Expand sidebar');
  toggle?.setAttribute('title', `${menuOnly ? 'Open navigation' : mode === 'full' || mode === 'drawer' ? 'Collapse sidebar' : 'Expand sidebar'} (⌘\\)`);
  toggle?.setAttribute('aria-expanded', String(mode !== 'rail'));
  menuSync();
};
narrow.addEventListener('change', () => { clearPeekTimers(); sidePeek = false; applySide(); });
compactSide.addEventListener('change', () => { clearPeekTimers(); sidePeek = false; drawer = false; applySide(); });
applySide();
const closeDrawer = () => { clearPeekTimers(); if (drawer || sidePeek) { drawer = false; sidePeek = false; applySide(); } };
onMenuOpen(at => { if (!(at instanceof Element) || !sidebar.contains(at)) closeDrawer(); });
document.getElementById('side-toggle').onclick = () => {
  clearPeekTimers(); sidePeek = false;
  if (narrow.matches || compactSide.matches) { drawer = !drawer; applySide(); return; }
  sideChoice = document.documentElement.dataset.side === 'rail' ? 'full' : 'rail';
  try { localStorage.setItem(SIDE_KEY, sideChoice); } catch {}
  applySide();
};
document.querySelector('main').addEventListener('pointerdown', e => {
  // Do not dismiss or reparent the control between its press and click.
  if (!e.target.closest('#side-toggle')) closeDrawer();
}, true);
addEventListener('keydown', e => { if (e.key === 'Escape' && (drawer || sidePeek)) { e.stopPropagation(); closeDrawer(); } }, true);

/** A row is named by its place (Papers, Patients), whichever of its sections it opens; before a project, Overview is Setup. */
// The Patients place is named Datasets in a project with no patient rows and no case (a study-level review keeps its tables there; owner,
// 6 Dec 2026, on the Sham review: "Patient???"). It reads Patients again as soon as one patient row is stored.
const holdsPatients = () => { const s = get(); return patientCountOf(s) > 0 || order().some(k => k === 'case' || k === 'ourCases'); };
const placeTitle = row => row.id === 'patients' && !holdsPatients() ? 'Datasets' : row.title;
const navTitle = k => { const row = ROW_OF.get(k); return row?.id === 'overview' && !projectMode(get()) ? 'Setup' : row ? placeTitle(row) : REGISTRY[k].meta.title; };
const navIcon = k => ROW_OF.get(k)?.icon ?? REGISTRY[k].meta.icon;
/** What the sidebar row of a place says, while that row is on screen: the title bar does not say it again. */
const navItem = k => { const row = ROW_OF.get(k); return `<button data-k="${k}" aria-label="${navTitle(k)}">
  ${icon(navIcon(k), { size: 16 })}
  <span>${navTitle(k)}</span><span class="count" data-c="${row ? `row:${row.id}` : k}"></span></button>`; };
let navShape = '';
function navTitles() {
  // Nav rows carry their name as text and aria-label; never as a hover overlay. Notifications and Settings are icons in the full
  // sidebar's foot: there they are named on hover (lib/tooltips.mjs places it), in the rail their labels show on the peek.
  document.querySelectorAll('#nav [data-k][title]').forEach(b => b.removeAttribute('title'));
  const footIcons = !document.documentElement.dataset.side || document.documentElement.dataset.side === 'drawer';
  document.querySelectorAll('#foot button[data-k]').forEach(b => { if (footIcons) b.setAttribute('title', b.getAttribute('aria-label')); else b.removeAttribute('title'); });
}
function drawNav() {
  if (firstScreen) return;   // the kept sidebar stands until the project is in
  // Before a project exists, only setup and Settings apply: the assistant,
  // inspector, file panel and workspace search have nothing to work on.
  document.documentElement.toggleAttribute('data-setup', !projectMode(get()));
  const keys = railKeys();
  const shape = `${keys.join('|')}|${projectMode(get())}|${keys.map(navTitle).join('|')}`;
  if (shape === navShape) return;
  navShape = shape;
  nav.innerHTML = keys.map(navItem).join('');
  nav.querySelectorAll('button[data-k]').forEach(b => b.onclick = () => railGo(b.dataset.k));
  cutNav(); navTitles(); menuSync();
}
const footItem = k => `<button data-k="${k}" aria-label="${REGISTRY[k].meta.title}">
  ${icon(REGISTRY[k].meta.icon, { size: 16 })}<span class="count" data-c="${k}"></span></button>`;
/** The foot: the Assistant with its label at the left, Notifications and Settings as icons at the right (v1 plan). */
function drawFoot() {
  const foot = document.getElementById('foot');
  if (foot.querySelector('#assist-toggle')) return;
  foot.innerHTML = `<button id="assist-toggle" title="Assistant (⌘J)" aria-label="Assistant">
  ${icon('assistant', { size: 16 })}<span>Assistant</span><span class="count" id="assist-count"></span></button>${FOOTER.map(footItem).join('')}`;
  foot.querySelectorAll('button[data-k]').forEach(b => b.onclick = () => go(b.dataset.k, { fromNavigation: true }));
}
drawFoot();
paintWork();
// Scoped to the two navigation lists. Views use data-k for their own field
// names, and a bare [data-k] query would reach into view content and treat an
// input as a nav button.
const navButtons = () => [
  ...nav.querySelectorAll('button[data-k]'),
  ...document.getElementById('foot').querySelectorAll('button[data-k]'),
];

// ---- document pane -------------------------------------------------------
const docpane = document.getElementById('docpane');
const divider = document.getElementById('divider');
const split = document.getElementById('split');
let openPaper = null;

// ---- right panes: how they open and close ---------------------------------
// The work changes width once, on the press, and the pane only slides and fades (transform and opacity): animating the width re-laid
// every view a dozen times. Closing, the pane leaves the flow at once ([data-leaving]); the top of the work stays in place.
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const PANE_IN = [{ transform: 'translateX(16px)', opacity: 0 }, { transform: 'none', opacity: 1 }];
function slidePane(el, open, done = () => {}) {
  el.__motion?.cancel(); el.__motion = null; delete el.dataset.leaving;
  if (reducedMotion()) { done(); return; }
  if (open) { el.__motion = el.animate(PANE_IN, { duration: 160, easing: 'cubic-bezier(.2,.7,.2,1)' }); return; }
  el.dataset.leaving = '';
  const m = el.__motion = el.animate([...PANE_IN].reverse(), { duration: 160, easing: 'ease-in' });
  m.onfinish = () => { if (el.__motion !== m) return; el.__motion = null; delete el.dataset.leaving; done(); };
  m.oncancel = () => { if (el.__motion !== m) return; el.__motion = null; delete el.dataset.leaving; };
}
/**
 * What the reader is looking at at the top of the work: the box under a point
 * just inside its top edge (a sticky header stays put by itself and is passed
 * over), with its offset from that edge.
 */
function noteAnchor(root = view) {
  if (root.scrollTop <= 0) return { root, atTop: true };
  const r = root.getBoundingClientRect();
  // a control just pressed in the work is what the reader is looking at (a row whose press opens the inspector: views/library.mjs selectPaper)
  const p = pressedNow();
  if (p?.isConnected && root.contains(p) && scrollerOf(p, root) === root) {
    const pr = p.getBoundingClientRect();
    if (pr.height && pr.bottom > r.top && pr.top < r.bottom) return { root, el: p, off: pr.top - r.top };
  }
  for (const fx of [0.3, 0.5, 0.15, 0.7]) {
    const el = document.elementFromPoint(r.left + r.width * fx, r.top + 24);
    if (!el || el === root || !root.contains(el)) continue;
    let pinned = false;
    for (let e = el; e && e !== root; e = e.parentElement) if (/sticky|fixed/.test(getComputedStyle(e).position)) { pinned = true; break; }
    if (!pinned) return { root, el, off: el.getBoundingClientRect().top - r.top };
  }
  return null;
}
function restoreAnchor(a) {
  if (!a) return;
  if (a.atTop) { a.root.scrollTop = 0; return; }
  if (!a.el.isConnected) return;
  const d = a.el.getBoundingClientRect().top - a.root.getBoundingClientRect().top - a.off;
  if (Math.abs(d) >= 1) a.root.scrollTop += d;
}
/**
 * Runs a change to the work's width with its reading place kept: at once, and
 * on each of the next frames while fitted toolbars, charts and container
 * queries settle, until the reader scrolls or presses something.
 */
// Opening and closing again, unscrolled between, returns to the same place:
// the place noted before the first change is kept for the second.
let placeHold = null, lastPlace = null;
function keepPlace(change) {
  placeHold?.stop();
  const again = lastPlace && lastPlace.a.root === view && view.scrollTop === lastPlace.top && (lastPlace.a.atTop || lastPlace.a.el?.isConnected);
  const a = again ? lastPlace.a : noteAnchor();
  change();
  restoreAnchor(a);
  lastPlace = a && { a, top: view.scrollTop };
  if (!a) return;
  let frames = 12, raf = 0;
  const stop = () => { cancelAnimationFrame(raf); placeHold = null; ['wheel', 'pointerdown', 'keydown', 'touchstart'].forEach(t => removeEventListener(t, stop, true)); };
  ['wheel', 'pointerdown', 'keydown', 'touchstart'].forEach(t => addEventListener(t, stop, { capture: true, passive: true }));
  const step = () => { restoreAnchor(a); lastPlace = { a, top: view.scrollTop }; if (--frames > 0) raf = requestAnimationFrame(step); else stop(); };
  raf = requestAnimationFrame(step);
  placeHold = { stop };
}

// Test and audit hooks (dev server only): a request waits for the first view, then runs in order, so a restored page cannot replace it.
let openShell, held = new Promise(r => openShell = r);   // one request at a time, each after the last one's page is shown
const INDEX_W = 232;   // an index list's column (.plist[data-index], workspace.css): its longest part name and icon, no more
let arrival = null;   // the page a "Needs attention" row landed on and what it said there: { view, a, narrowed, fixed } (drawArrival)
const whenShellReady = run => held = held.then(run, run);
if (location.protocol === 'http:') window.__lykosPanes = {
  go: (key, opts) => whenShellReady(() => go(key, { link: false, ...opts })),   // as the sidebar's unless link: true
  /** The page shown now: the sidebar marks its row, which holds several pages since the six-place panel (v1 plan), so tests ask here. */
  current: () => currentKey,
  /** Every page the project lists, in the panel's order (each row's sections, then the foot's): what the rail reached one button a page before the six-place panel. */
  pages: () => order(),
  openDocument: (id = get().papers?.find(p => p.pdf)?.id || get().papers?.[0]?.id, locator = null) => whenShellReady(() => id && openDocument(id, locator)),
  closeDocument: () => whenShellReady(() => closeDocument()),
  assist: open => whenShellReady(() => toggleAssist(open)),
  topbar,
  showStudy: (id, hasDoc) => whenShellReady(() => ctx.showStudy(id, hasDoc)),   // a study opened from a table or link (tests)
  command: id => whenShellReady(() => menuCommand(id)),   // a menu item, as the native menu would send it (tests)
  quit: () => whenShellReady(() => quitApp()),
};

function openDocument(paperId, locator = null, opener = null) {
  if (!readerMod) {   // nothing on screen changes until the reader is here: the pane then opens exactly as before
    const seq = ++readerSeq;
    PANES.reader().then(m => { readerMod = m; if (seq === readerSeq) openDocument(paperId, locator, opener); },
      err => { console.warn('[reader]', err); subtitle.textContent = `Could not open the document: ${err.message}`; });
    return;
  }
  const was = openPaper;
  documentOpener = opener;
  // Opening a document leaves expanded chat so the reader can take focus.
  if (assistExpanded) expandChat(false);
  openPaper = paperId;
  keepPlace(() => {
    docpane.hidden = false;
    if (!was) slidePane(docpane, true);
    divider.hidden = false;
    // Single-pane with a document open, the item shows beside it, not the list.
    if (!plist.hidden) pane = 'detail';
    arrange();
  });
  // An overlay inspector obscures and dims the PDF; dismiss it without
  // changing the user's preference for a docked inspector on wider layouts.
  if (assistOpen() && (split.classList.contains('insp-over') || split.classList.contains('insp-sheet'))) toggleAssist(false, null, true);
  reader.mount(docpane, { ...ctx, locator, paperId, head: true });
  if (opener) docpane.querySelector('#close')?.focus({ preventScroll: true });
  if (assistOpen()) { followFocusScope(); drawAssist(); }
}
// Enlarge (the reader's head, ⌘↵): the docked pane covers the whole work area, the same element and reader, so the page, its scroll and its
// highlight stay; Reduce, Esc or the browser's Back put it back beside the page, which was never left. Closing the document ends it too.
let docLarge = false;
function enlargeDocument(on = !docLarge) {
  on = !!on && !!openPaper && !docpane.hidden;
  const changed = on !== docLarge;
  docLarge = on;
  split.classList.toggle('doc-large', on);
  const b = docpane.querySelector('#rd-full');
  if (b) {
    b.setAttribute('aria-pressed', String(on));
    const label = b.querySelector('.ui-act-label'); if (label) label.textContent = on ? 'Reduce' : 'Enlarge';
    const svg = b.querySelector('svg'); if (svg) svg.outerHTML = on ? icon('reduce-size') : icon('full-size');
  }
  if (!changed) return;   // a document drawn again into the enlarged pane only repaints its button
  if (on) navHistory?.step('doc-large', () => enlargeDocument(false)); else navHistory?.drop('doc-large');
  arrange();
}
function closeDocument() {
  readerSeq++;   // a document still loading its reader is no longer wanted
  if (!openPaper && docpane.hidden) return;
  enlargeDocument(false);
  openPaper = null;
  reader.unmount?.();
  const empty = () => { if (!openPaper) { docpane.hidden = true; docpane.innerHTML = ''; } };
  keepPlace(() => {
    divider.hidden = true;
    slidePane(docpane, false, empty);
    if (!docpane.dataset.leaving) empty();
    arrange();
  });
  if (assistOpen()) { followFocusScope(); drawAssist(); }
  const origin = typeof documentOpener === 'function' ? documentOpener() : documentOpener;
  if (origin?.isConnected && origin.getClientRects().length) origin.focus({ preventScroll: true });
  documentOpener = null;
}

// Project memory (lib/project-memory.mjs) is searched from the palette without
// a model call; a hit opens the work it came from.
async function openProjectHit(hit) {
  if (!hit) return;
  if (hit.kind === 'accepted_cell' && (await viewOf('extraction')).focusCell(hit.paper_id, hit.column_id)) {
    go('extraction');
    if (hit.locator) openDocument(hit.locator.doc_id, hit.locator);
  } else if (hit.kind === 'paper') { go('library'); if (get().papers.find(p => p.id === hit.paper_id)?.pdf) openDocument(hit.paper_id); }
  else if (hit.kind === 'note') { go('library'); if (hit.paper_id) openDocument(hit.paper_id, { page: hit.page }); }
  else if (hit.kind === 'screening_decision') go('screening');
  else if (hit.kind === 'analysis') go('analysis');
  else if (hit.kind === 'manuscript_draft') go('manuscript');
  else go('protocol');
}

// Divider drag, with the width remembered.
const savedWidth = localStorage.getItem('lykos.docWidth');
if (savedWidth) docpane.style.setProperty('--doc-w', savedWidth);
divider.addEventListener('pointerdown', e => {
  e.preventDefault();
  divider.setPointerCapture(e.pointerId);
  document.body.classList.add('resizing');
  const move = ev => {
    const rect = split.getBoundingClientRect();
    const w = Math.min(rect.width * 0.72, Math.max(320, rect.right - ev.clientX));
    docpane.style.setProperty('--doc-w', `${Math.round(w)}px`);
  };
  const up = () => {
    divider.removeEventListener('pointermove', move);
    divider.removeEventListener('pointerup', up);
    document.body.classList.remove('resizing');
    localStorage.setItem('lykos.docWidth', docpane.style.getPropertyValue('--doc-w'));
    reader.reflow?.();
  };
  divider.addEventListener('pointermove', move);
  divider.addEventListener('pointerup', up);
});
divider.addEventListener('keydown', e => {
  const step = e.shiftKey ? 48 : 16;
  const cur = docpane.getBoundingClientRect().width;
  if (e.key === 'ArrowLeft') docpane.style.setProperty('--doc-w', `${Math.round(cur + step)}px`);
  else if (e.key === 'ArrowRight') docpane.style.setProperty('--doc-w', `${Math.round(Math.max(320, cur - step))}px`);
  else return;
  e.preventDefault();
  localStorage.setItem('lykos.docWidth', docpane.style.getPropertyValue('--doc-w'));
  reader.reflow?.();
});

// ---- assistant drawer ----------------------------------------------------
const assistEl = document.getElementById('assist');
const assistLog = document.getElementById('assist-log');
const assistDetailsFoot = document.getElementById('assist-details-foot');
const detailPaging = listPagingScope(assistLog, () => drawDetails());
// the chat composer (ui-actions.css): its controls placed by the builder
document.getElementById('assist-composer-host').outerHTML = uiComposer({ id: 'assist-composer', form: false, input: { id: 'assist-in', label: 'Message', placeholder: 'Ask about this project' },
  send: { id: 'assist-send', label: 'Send', kbd: 'Enter' }, stop: { id: 'assist-stop', label: 'Stop' }, tools: composerTools(), head: { id: 'assist-attach', label: 'Attached to the next message' }, queue: { id: 'assist-queued', label: 'Message waiting to send' } });
// Find in chat: the shared find bar (count, field, Previous | Next, Close), shown in place when the chat's More asks for it.
{
  const find = barEl(uiBar({ kind: 'tools', density: 'dense', stack: false, label: 'Find in chat', id: 'assist-find', cls: 'assist-find', status: { id: 'assist-find-count', text: '', ch: 16 },
    filters: [{ type: 'search', id: 'assist-find-in', label: 'Find in chat', placeholder: 'Find in chat' }],
    actions: [uiGroup({ id: 'assist-find-steps', label: 'Matches', items: [{ id: 'assist-find-prev', label: 'Previous match', icon: 'arrow-up' }, { id: 'assist-find-next', label: 'Next match', icon: 'arrow-down' }] }),
      { id: 'assist-find-close', label: 'Close chat search', icon: 'close', role: 'quiet', keep: true }] }));
  find.hidden = true;
  document.getElementById('assist-find-host').replaceWith(find);
}
const assistIn = document.getElementById('assist-in');
let assistExpanded = false, dockedHistory = null, chatFindIndex = 0;
// The home over a used chat (lib/chat-home.mjs): the app opens on it; its first question starts a new chat.
let chatHome = false;
let inspHeld = false;
const assistHome = document.getElementById('assist-home');
const chatHomeMod = lazyModule(() => import('./lib/chat-home.mjs'), 'the chat home');
// The first screen (owner, 2 Nov 2026: "startup could be much better to the scene that i see the chat view"). A project whose last start
// opened on the chat home opens on it again before its file is read: the home, the sidebar and the status line as they were drawn then,
// kept per project for this build (lykos.firstScreen), inert, with the composer ready to type into. Once the project is in, the home is
// drawn from it and everything answers; Enter pressed before that sends then. The page under the home is drawn when the chat gives way.
const FIRST_SCREEN = 'lykos.firstScreen', FIRST_SCREENS = 4, BUILD_ID = document.querySelector('meta[name="lykos-build"]')?.content || '';
let firstScreen = null;    // the kept picture on screen while the project is read
let sendWaiting = false;   // Enter on the kept picture
let pagePending = false;   // the page under a home opened at the start is drawn when the chat gives way to it
let pageAsked = false;     // a page was chosen before the start had drawn its own
const firstScreens = () => { try { return JSON.parse(localStorage.getItem(FIRST_SCREEN) || '{}') || {}; } catch { return {}; } };
function showFirstScreen(kept) {
  firstScreen = kept; chatHome = true;
  document.documentElement.removeAttribute('data-setup');   // drawNav waits for the project: nothing of the setup state shows
  nav.innerHTML = kept.nav; nav.inert = true;
  for (const [k, [text, hidden]] of Object.entries(kept.foot || {})) {
    const b = document.querySelector(`#foot button[data-k="${k}"]`);
    if (b) { b.hidden = hidden; b.querySelector('.count')?.replaceChildren(document.createTextNode(text)); }
  }
  document.getElementById('proj-name').textContent = kept.label;
  openHome();
  performance.mark('lykos:first-screen');
}
/** The full chat at the start: shown in place, not slid in; the panel it gives way to is the one open before, if any. */
function openHome() {
  const open = assistOpen();
  assistEl.hidden = false;
  expandChat(true);
  transitionPage(assistEl);
  if (!open) panelBeforeChat = null;
}
/** The project is in: the sidebar and status line are drawn from it (wireProjects, drawNav), and the home next. */
function liveFirstScreen() {
  if (!firstScreen) return;
  firstScreen = null; navShape = '';
  nav.inert = false;
}
let keepScreenT = null;
function keepFirstScreen() {   // what the home shows, kept for the next start once the page is quiet (lib/first-screen.mjs)
  clearTimeout(keepScreenT);
  keepScreenT = setTimeout(() => (typeof requestIdleCallback === 'function' ? requestIdleCallback : requestAnimationFrame)(() => {
    if (firstScreen || !BUILD_ID || !assistExpanded || !chatHome || assistHome.hidden || !assistHome.children.length || projects.isNone()) return;
    import('./lib/first-screen.mjs').then(m => m.keepScreen({ key: FIRST_SCREEN, keep: FIRST_SCREENS, id: projects.currentId(), build: BUILD_ID, title: assistLog, home: assistHome, nav }), () => {});
  }), 1500);
}
let sideMode = 'review';
// The chat's tools row (lib/assist-tools.mjs); clicks answered by id.
document.getElementById('assist-controls-host').append(barEl(uiBar(inspectorControls)));
let assistTools = null;
function mountAssistTools() {
  const next = barEl(uiBar(assistToolsSpec()));
  next.hidden = assistTools ? assistTools.hidden : true;   // drawAssist shows it on the Chat tab
  if (assistTools) assistTools.replaceWith(next); else assistEl.querySelector('.assist-head').append(next);   // last in the head: row 2, after expand and close (a bar's gap rule spaces what follows a bar)
  assistTools = next;
}
mountAssistTools();
/** One picker's value, in place: the tooltip carries the whole text when the row clips it, the accessible name always does. */
function setToolValue(id, value, detail = '', shown = value) {
  const el = assistEl.querySelector(`#${id}`), span = el?.querySelector('.ui-picker-value');
  if (!span) return;
  if (span.textContent !== shown) span.textContent = shown;
  span.title = detail || value;
  el.setAttribute('aria-label', `${el.title}: ${value}`);
}
function assistOpen() { return !assistEl.hidden && assistEl.dataset.leaving == null; }
// What the assistant is told with every message: the same picture every model
// action gets (lib/aid.mjs describe), plus anything the view adds of its own.
function viewContext(context = currentContext()) {
  let own = '';
  try { own = VIEWS[currentKey]?.assistContext?.() || ''; } catch {}
  return [aid.describe(context), own, attachStore.module()?.attachedText()].filter(Boolean).join('\n\n');
}

/**
 * What the person is looking at, now: the view, what in it has focus (the
 * view's own focus(), when it has one), the document open beside it and the
 * page shown, and any text selected. Captured when an action is chosen, so the
 * action works on what was in front of the person at that moment.
 */
let heldSelection = '';
let explorerAtLoad = null;   // the tree is on its way because the Files tab was open at start: the first view waits for it
function selectedContextText(selection = getSelection?.()) {
  // Browsers expose selected input values (including the Calls field) through the document selection.
  if (document.activeElement?.closest('.chat-budget-pop') || selection?.anchorNode?.parentElement?.closest('.chat-budget-pop, .assist-foot')) return '';
  return String(selection || '').trim();
}
const contextSelection = () => (selectedContextText() || heldSelection).slice(0, 6000);
function currentContext() {
  const v = VIEWS[currentKey];
  let focus = null, doc = null;
  try { focus = v?.focus?.() || null; } catch {}
  const selectedFile = sideMode === 'files' ? explorer.module()?.selectedFile() || '' : '';
  if (selectedFile && currentKey !== 'files') focus = { kind: 'file', label: selectedFile.split('/').pop(), detail: selectedFile };
  if (openPaper) try { doc = reader.focus?.() || null; } catch {}
  return { view: currentKey, viewTitle: v?.meta.title || '', focus, document: doc, selection: contextSelection() };
}
function nextMessageContext() {
  const c = currentContext();
  const scope = [c.viewTitle, c.focus?.label?.split(', ')[0], c.document && `${c.document.label || 'document'}, p. ${c.document.page}`].filter(Boolean).join(', ');
  return { scope, tokens: assistant.estimate(assistIn.value, viewContext(c), activeFocus()) };
}
const selectionNote = document.getElementById('assist-note');
let notedSelection = '';
function assistNote() {
  fitAssistSoon();
  const ready = assistOpen() && assistTab === 'chat' && modelConfigured(assistant.sessionProfile(settings.profiles(), settings.modelFor('chat')));
  const selected = ready ? contextSelection() : '';
  if (selected === notedSelection) {
    if (ready && !selected && selectionNote.firstChild) selectionNote.replaceChildren(); // A model was connected after a setup prompt.
    return;
  }
  notedSelection = selected;
  if (!selected) { selectionNote.replaceChildren(); return; }
  selectionNote.innerHTML = `<span class="assist-sel">${selected.length} characters selected <button type="button" class="link" id="assist-sel-x" title="Leave the selection out">Leave out</button></span>`;
}
selectionNote.addEventListener('click', e => {
  if (!e.target.closest('#assist-sel-x')) return;
  heldSelection = '';
  getSelection()?.removeAllRanges();
  assistNote();
  assistIn.focus();
});
function activeFocus() {
  if (currentKey === 'files') return { view: 'files', file: { name: VIEWS.files.headerTitle(), path: VIEWS.files.shown() } };
  const cell = currentKey === 'extraction' ? VIEWS.extraction.selection?.() : null;
  const paperId = cell?.paperId || (currentKey === 'library' ? VIEWS.library.selection?.() : null)
    || (currentKey === 'screening' ? VIEWS.screening.selection?.() : null);
  const searchRecord = currentKey === 'search' ? VIEWS.search.selection?.() : null;
  const documentFocus = reader.context?.();
  const activePaper = paperId || (searchRecord ? null : openPaper || documentFocus?.paper_id);
  return { view: currentKey, ...(activePaper ? { paper_id: activePaper } : {}),
    ...(searchRecord ? { record: searchRecord } : {}),
    ...(cell ? { column_id: cell.columnId } : {}),
    ...(documentFocus && documentFocus.paper_id === activePaper ? {
      page: documentFocus.page, selected_text: documentFocus.selected_text,
    } : {}) };
}
let lastAssistError = '';
// The chat's scope follows what is open: a cell, a paper, or the project.
function followFocusScope() {
  const focus = activeFocus();
  assistant.setScope(focus.column_id ? { kind: 'cell', paper_id: focus.paper_id, column_id: focus.column_id }
    : focus.paper_id ? { kind: 'paper', paper_id: focus.paper_id } : { kind: 'project' });
}
// The link under a checked citation opens the exact page and quote.

let assistTab = 'details';
let chatPeek = null;
let repaintStatus = () => {};   // set once the status bar is wired
// The views' actions load on first use (lib/aid.mjs ensureAid). A saved proposal needs its describers to be counted and drawn, so the count
// waits (`aidOpen` is null, the old text stays) until they are here; the menu, the palette, Proposals and the assistant's tools await ensureAid.
let aidWaking = false, aidSaid = false;
// Batch extraction's status and Proposals entry (views/batch-*.mjs), loaded when a batch has left something; null until then.
function batchLoad() {
  return batchLoading ||= Promise.all([import('./views/batch-control.mjs'), import('./views/batch-proposals.mjs')])
    .then(([c, p]) => (batchMod = { ...c, ...p }), err => { batchLoading = null; throw err; });
}
function batchOf() {
  if (!batchMod && !batchLoading && batchPresent(get())) batchLoad().then(() => { repaintStatus(); if (assistOpen() && assistTab === 'proposals') drawAssist(); }, batchFailed);
  return batchMod;
}
let batchSaid = false;
function batchFailed(err) {
  console.warn('[batch]', err);
  if (!batchSaid) { batchSaid = true; subtitle.textContent = `Could not load batch extraction: ${err.message}`; }
}
function aidFailed(err) {
  console.warn('[aid]', err);
  if (!aidSaid) { aidSaid = true; subtitle.textContent = `Could not load the assistant's actions: ${err.message}`; }
}
function wakeAid() {
  if (aidWaking || !aid.aidNeeded()) return;
  aidWaking = true;
  aid.ensureAid().then(() => { if (assistOpen()) drawAssist(); else document.getElementById('aid-count').textContent = aid.openCount() || ''; repaintStatus(); }, aidFailed).finally(() => { aidWaking = false; });
}
const aidOpen = () => { if (aid.aidNeeded()) { wakeAid(); return null; } return aid.openCount(); };
/** Runs `fn` once the actions are here: at once when they are, else after the import; a failed import is said in the subtitle. */
function withAid(fn) { if (aid.aidReady()) return fn(); return aid.ensureAid().then(fn, aidFailed); }
const assistantProgress = lazyModule(() => import('./lib/assistant-progress-ui.mjs'), 'assistant progress');
let progressWaking = false;
function wakeAssistantProgress() {
  if (progressWaking) return;
  progressWaking = true;
  assistantProgress.ensure().then(() => { if (assistTab === 'chat') drawAssist(); }, err => { subtitle.textContent = err.message; }).finally(() => { progressWaking = false; });
}
const activityRows = (steps, key) => assistantProgress.ready() ? assistantProgress.module().activityRows(steps, key, get().papers) : (wakeAssistantProgress(), '');
let chatFollow = true, lastChatSurface = '';
const followChatEnd = () => { if (chatFollow && assistTab === 'chat') assistLog.scrollTop = assistLog.scrollHeight; };
assistLog.addEventListener('scroll', () => { if (assistTab === 'chat') chatFollow = assistLog.scrollHeight - assistLog.scrollTop - assistLog.clientHeight < 64; }, { passive: true });
const chatContentUpdates = new MutationObserver(() => { if (chatFollow && assistTab === 'chat') requestAnimationFrame(followChatEnd); });
chatContentUpdates.observe(assistLog, { childList: true, subtree: true, characterData: true });
assistLog.addEventListener('load', () => requestAnimationFrame(followChatEnd), true);
let activityFrame = 0;
function paintAssistantActivity() {
  cancelAnimationFrame(activityFrame); activityFrame = 0;
  const host = assistLog.querySelector('.assist-live'), run = assistant.activity();
  if (!host || !run) return;
  const follow = chatFollow;
  if (!assistantProgress.ready()) { wakeAssistantProgress(); return; }
  const liveBlocks = (run.blocks || []).filter(b => b.type === 'plan' || b.type === 'choose');
  const planHtml = liveBlocks.length ? (chatAnswers.ready() ? chatAnswers.module().renderAnswerBlocks(liveBlocks, 0, get(), { live: true }) : (wakeAnswers(), '')) : '';
  const restore = assistantProgress.module().paintActivity(host, run, get().papers, planHtml);
  enhancePageUi(host);
  turnUi.module()?.wireChoices(host, run, () => assistIn.focus());
  restore?.();
  if (follow) assistLog.scrollTop = assistLog.scrollHeight;
}
let activityClock = null;
assistant.onActivity(() => {
  drawQueued();
  if (!activityFrame && assistant.busy()) activityFrame = requestAnimationFrame(paintAssistantActivity);
  if (assistant.busy() && !activityClock) activityClock = setInterval(() => {
    const run = assistant.activity(), clock = assistLog.querySelector('[data-live-elapsed]');
    if (run && clock) clock.textContent = elapsedLabel(Date.now() - run.startedAt);
    assistLog.querySelectorAll('[data-plan-since]').forEach(x => { x.textContent = elapsedLabel(Date.now() - x.dataset.planSince); });   // lib/work-plan.mjs
  }, 1000);
  if (!assistant.busy()) { clearInterval(activityClock); activityClock = null; }
});
const REPLY_ENDED = ['stopped', 'error', 'interrupted', 'incomplete', 'budget'];
/** What can be done with a reply, one quiet row. A finished reply offers Copy, Into manuscript, To do and (the last one) Retry. One that ended with saved work offers Resume,
 *  and starting again from the question is in More beside Branch: the two are never side by side. One that ended with nothing saved offers Retry. */
function replyActions(i, t, last, greeting) {
  const ended = REPLY_ENDED.includes(t.status), resume = last && ended && (t.blocks?.length || t.agents?.some(a => a.text));
  const secondary = [
    { id: `assist-ms-${i}`, label: 'Into manuscript', icon: 'manuscript', attrs: { 'data-ms': i } },
    { id: `assist-todo-${i}`, label: 'To do', icon: 'tasks', attrs: { 'data-todo': i } },
    { id: `assist-remember-${i}`, label: 'Remember this', icon: 'pin', attrs: { 'data-remember': i } }
  ];
  const acts = [
    ...(ended ? [] : [{ id: `assist-copy-${i}`, label: 'Copy', icon: 'copy', attrs: { 'data-copy': i } },
      ...(greeting ? [] : secondary)]),
    ...(resume ? [{ id: `assist-resume-${i}`, label: 'Resume', icon: 'run', attrs: { 'data-resume': true } }]
      : last ? [{ id: `assist-retry-${i}`, label: 'Retry', icon: 'refresh', attrs: { 'data-retry': true } }] : []),
  ].map(a => ({ role: 'quiet', plain: true, presence: 'reserve', ...a }));   // icons; the words are tooltips
  const overflow = [...(greeting && !ended ? secondary : []), ...(resume ? [{ id: `assist-restart-${i}`, label: 'Start again', icon: 'refresh', attrs: { 'data-retry': true } }] : []),
    { id: `assist-branch-${i}`, label: 'Branch from here', icon: 'branch', attrs: { 'data-branch': i } }];
  // data the connection may not receive (lib/assistant.mjs allow): asked here, not in Settings
  const allow = last && t.allow ? uiNotice({ id: `assist-allow-${i}`, label: 'Data not sent', text: `Allow ${t.allow.what} to go to ${t.allow.who} from now on?`,
    actions: [{ id: `assist-allow-go-${i}`, label: 'Allow and retry', icon: 'key', role: 'primary', attrs: { 'data-allow': i } }] }) : '';
  return `${allow}<div class="assist-acts${ended ? ' visible' : ''}">${uiBar({ kind: 'tools', label: 'Reply actions', id: `assist-acts-${i}`, density: 'dense', plainMore: true, actions: acts, overflow, budget: { n: 5, reason: 'a reply offers copy, manuscript, to do and retry or resume; the width engine folds what does not fit' } })}</div>`;
}
/** A reply action reports what it did as a fill and a tooltip: its label never changes, so nothing around it moves. */
const actDone = (b, text) => { b.setAttribute('aria-pressed', 'true'); b.title = text; };
// ask_person waits on lib/assist-turn-ui.mjs askPerson: a choice pressed, 1 to 5 in an empty composer, or its words as Other
const askWaitingHere = () => !!turnUi.module()?.askWaiting(assistant.activity());
const answerAsk = pick => turnUi.module()?.answerAsk(pick);
const askPerson = q => turnUi.ensure().then(m => m.askPerson(q, { placeholder: t => { assistIn.placeholder = t || 'Ask about this project'; }, notify: q => { if (!document.hasFocus()) notifyDone('Lykos needs your answer', q); } }));
// A paper run (lib/paper-run.mjs): a stage's turn is sent as the composer sends, its brief going with the page's context, not as the person's words.
let turnBrief = '';
const runCtx = { host: document.querySelector('.assist-foot'), busy: () => assistant.busy(),
  start: (message, brief, page) => { turnBrief = brief; assistantShellOpen(page).then(() => { assistIn.value = message; assistSend(); }); } };
// The one message waiting while this chat works (lib/assistant.mjs enqueue; its row in lib/chat-queued.mjs, loaded when one waits).
const queuedRow = lazyModule(() => import('./lib/chat-queued.mjs'), 'the waiting message');
function drawQueued() {
  if (assistIn.placeholder === 'Ask about this project' || assistIn.placeholder === 'Write the next message') assistIn.placeholder = assistant.busy() ? 'Write the next message' : 'Ask about this project';   // not while a question waits for an answer
  const q = assistant.queued();
  if (q) queuedRow.ensure().then(m => m.draw(q, assistant, assistIn), () => {});
  else queuedRow.module()?.draw(null, assistant, assistIn);
}
let drawnTranscript = null;
function drawAssist({ keepTranscript = false } = {}) {
  if (keepTranscript && assistTab === 'chat' && !assistExpanded && drawnTranscript?.version === getVersion()
      && drawnTranscript.first.deref() === assistLog.firstElementChild && drawnTranscript.busy === assistant.busy()) {
    assistNote();
    return;
  }
  drawnTranscript = null;
  if (assistTab !== 'chat') syncDetailsTab();   // the chat's own redraws leave it: a page change syncs it (paint)
  if ((get().paperRun && !get().paperRun.ended) || document.getElementById('pr-card')) paperRunUi.ensure().then(m => m.drawCard(runCtx));
  assistEl.dataset.tab = assistTab;
  const scrollTop = assistLog.scrollTop;
  const surface = `${assistTab}:${assistant.currentSession()?.id || ''}`;
  if (surface !== lastChatSurface) { chatFollow = true; lastChatSurface = surface; }
  const follow = chatFollow;
  const opened = new Set([...assistLog.querySelectorAll('details[open][data-activity-key]')].map(d => d.dataset.activityKey));
  document.querySelectorAll('#assist-tabs [data-tab]').forEach(b => {
    const on = b.dataset.tab === assistTab; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
  const n = aidOpen();
  if (n != null) document.getElementById('aid-count').textContent = n ? String(n) : '';
  document.querySelector('.assist-foot').hidden = assistTab !== 'chat';
  if (assistTab !== 'details') assistDetailsFoot.replaceChildren();
  assistTools.hidden = assistTab !== 'chat' || assistEl.classList.contains('chat-history-view');
  document.getElementById('assist-expand').hidden = assistTab !== 'chat';
  if (assistTab !== 'chat') { closeChatHistory(); dockedHistory = null; }
  if (assistTab === 'proposals') { drawProposals(); return; }
  if (assistTab === 'details') { drawDetails(); return; }
  proposalsDrawn = '';
  const cfg = assistant.sessionProfile(settings.profiles(), settings.modelFor('chat')); const ok = modelConfigured(cfg);
  setToolValue('assist-model', ok ? (assistant.sessionTeam()?.name || shortModel(cfg.model, cfg)) : 'Set up a model', ok ? `${cfg.model}${cfg.provider==='chatgpt'?' (ChatGPT plan)':''}, Effort: ${effortLabel(cfg.effort)}` : '');
  setToolValue('assist-mode', modeLabel(modeOf(assistant.currentSession())), MODES.find(m => m.id === modeOf(assistant.currentSession())).detail);
  document.getElementById('assist-send').disabled = assistant.busy();
  document.getElementById('assist-send').hidden = assistant.busy();
  document.getElementById('assist-stop').hidden = !assistant.busy();
  drawQueued();
  assistNote();
  const session = assistant.currentSession();
  setToolValue('assist-session', assistant.sessionName(session), '', fitWords(assistant.sessionName(session), SESSION_CH));
  const turns = assistant.turns();
  // Full width, a model and nothing said (or the home over a used chat): the home.
  const home = assistExpanded && ok && (chatHome || !turns.length);
  assistEl.toggleAttribute('data-home', home); assistHome.hidden = !home;
  if (home) setToolValue('assist-session', 'New chat', '', 'New chat');
  if (assistExpanded) topbar.set(chatHead(home ? 'New chat' : assistant.sessionName(session), turns.length && !home));
  document.getElementById('assist-export').disabled = !turns.length || home;
  dockedHistory?.refresh();

  if (home && firstScreen) {
    if (assistHome.dataset.kept !== '1') { assistLog.innerHTML = firstScreen.title; assistHome.innerHTML = firstScreen.home; assistHome.inert = true; assistHome.dataset.kept = '1'; }
    return;
  }
  if (home) {
    if (!chatHomeMod.ready()) { chatHomeMod.ensure().then(() => drawAssist(), err => { subtitle.textContent = err.message; }); return; }
    assistHome.inert = false; delete assistHome.dataset.kept;
    const homeBegan = performance.now();
    chatHomeMod.module().drawHome({ log: assistLog, below: assistHome, state: get(), views: order(), iconOf: k => REGISTRY[k]?.meta.icon, sessions: assistant.sessions(), busy: assistant.busy(), error: lastAssistError,
      ask: text => { assistIn.value = text; assistSend(); }, openChat: id => { changeChat(() => assistant.selectSession(id)); assistIn.focus(); },
      start: id => chatHomeMod.module().runStart(id, { go, redraw: drawAssist, box: assistIn, send: assistSend }) });
    timing('draw chat home', homeBegan);
    if (!performance.getEntriesByName('lykos:first-view').length) performance.mark('lykos:first-view');
    keepFirstScreen();
    updateChatFind(); return;
  }
  if (!turns.length) {
    // Nothing said yet: what this view is usually asked, ready to send.
    // the page's questions from the registry (lib/assist-menu.mjs), the project-wide one last
    const asks = ok ? pageHelp(currentKey).asks : ['Show screening counts', 'List library records'];
    const sug = [...new Set(asks.filter(a => a !== PROJECT_ASK)), PROJECT_ASK], page = REGISTRY[currentKey]?.meta.title;
    assistLog.innerHTML = `<div class="assist-empty">${ok ? `<h3>${esc(page ? `Ask about ${page}` : 'Ask about this project')}</h3>` : assistModelNotice()}${assistSuggestions({ items: sug })}</div>`;
    if (lastAssistError) assistLog.insertAdjacentHTML('beforeend', `<div class="assist-msg assistant" role="alert">${esc(lastAssistError)}</div>`);   // a refusal before any turn
    assistLog.querySelector('[data-chat-model]')?.addEventListener('click',openModelSettings);
    assistLog.querySelectorAll('[data-sugg]').forEach(b => b.onclick = () => { assistIn.value = b.dataset.sugg; assistIn.dispatchEvent(new Event('input')); assistSend(); });
    updateChatFind();
    return;
  }
  const lastReply = turns.map(t => t.role).lastIndexOf('assistant');
  const reply = (t, i) => t.agents?.some(a=>a.phase==='conversation') ? '' : replyHtml(chatAnswers.module()?.displayedAnswerText(t, get()) ?? t.text, t.cites, i);
  const chartModels = new Map();
  const answerBlocks = (blocks, i, text) => !blocks?.length ? '' : chatAnswers.ready() ? chatAnswers.module().renderAnswerBlocks(blocks, i, get(), { hasReply: !!text?.trim(), chartModels }) : (wakeAnswers(), '');
  const toolCount = t => visibleActivity(t.steps).length;
  const tu = turnUi.module(), trail = t => tu ? tu.trailOf(t, get().papers) : { text: toolCount(t) ? `${toolCount(t)} steps` : 'Answered', tip: '' };
  if (!turnUi.ready()) turnUi.ensure().then(() => { if (assistTab === 'chat') drawAssist(); }, () => {});
  if (turns.some(t => t.proposals?.length) && aid.aidNeeded()) wakeAid();
  const ledger = aid.aidReady() ? aid.aidNow() : null;
  const foldedAt = session?.compacted ? session.foldedTo : -1;   // the summary covers the messages before this one
  assistLog.innerHTML = turns.map((t, i) => `${i === foldedAt ? '<div class="meta assist-fold-note" data-fold-note>Earlier messages are summarized</div>' : ''}<div class="assist-msg ${t.role}" data-turn="${i}" tabindex="-1">${
    t.role === 'assistant' ? (tu?.replyByline(t) || '') + reply(t, i) + answerBlocks(t.blocks, i, t.text) + (chatPapers.ready() ? chatPapers.module().paperCards(t, i, get()) : '') + teamReports(t,i) : `<div class="assist-user-text">${esc(t.text)}</div>${t.attached?.length ? `<div class="meta assist-user-attached">${esc(`Attached: ${t.attached.map(a => `${a.word}: ${a.label}`).join('; ')}`)}</div>` : ''}`}${
    t.reference ? `<div class="assist-reference"><strong>${esc(t.reference.title || 'Title needed')}</strong>
      <span class="meta">${esc([t.reference.authors?.join(', '), t.reference.journal, t.reference.year, t.reference.doi].filter(Boolean).join('; '))}</span>
      <button data-reference="${i}"${t.referenceSavedId ? ' disabled' : ''}>${t.referenceSavedId ? 'In the Library' : 'Add to Library'}</button></div>` : ''}${
    tu ? tu.reviewLine(t, i, get(), ledger) + tu.planFold(t, i) : ''}${
    t.role === 'assistant' ? (toolCount(t)
      ? `<details class="assist-steps" data-activity-key="turn-${i}"><summary title="${esc(trail(t).tip)}">${esc(trail(t).text)}</summary>${activityRows(t.steps, `turn-${i}`)}</details>`
      : trail(t).text === 'Answered' ? '' : `<div class="assist-steps" title="${esc(trail(t).tip)}">${esc(trail(t).text)}</div>`) : ''}${
    t.role === 'assistant' ? replyActions(i, t, i === lastReply && i === turns.length - 1 && !assistant.busy(), !toolCount(t) && tu?.isGreeting(turns[i - 1]?.text)) : `<div class="assist-message-menu">${uiRowEnd({ more: { label: 'Message actions', attrs: { 'data-message-more': i } } })}</div>`}</div>`).join('') + (tu ? tu.followUpsAfter(turns, { busy: assistant.busy(), question: assistant.lastQuestion(), state: get(), currentView: currentKey, views: railKeys(), iconOf: k => REGISTRY[k]?.meta.icon }) : '');
  if (lastAssistError) assistLog.insertAdjacentHTML('beforeend', `<div class="assist-msg assistant">${esc(lastAssistError)}</div>`);
  if (assistant.busy()) {
    const p = document.createElement('div'); p.className = 'assist-live'; assistLog.append(p);
    paintAssistantActivity();
  }
  turns.forEach((t, i) => (t.cites || []).forEach((c, j) => {
    const b = assistLog.querySelector(`[data-cite="${i}:${j}"]`);
    if (b) b.onclick = () => openDocument(c.doc_id, { page: c.page, rects: c.rects, quote: c.quote, kind: 'text' });
  }));
  chatAnswers.module()?.wireAnswerBlocks(assistLog, turns, chatBlockActions(turns), chartModels);
  if (chatPapers.ready()) chatPapers.module().wirePaperCards(assistLog, id => openStudy(ctx, id), turns); else chatPapers.ensure().then(drawAssist, () => {});
  enhancePageUi(assistLog);
  assistLog.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => { try { await answersFor([turns[+b.dataset.copy]]); await navigator.clipboard.writeText(replyText(turns[+b.dataset.copy])); actDone(b, 'Copied'); } catch { b.title = 'Select the text to copy it'; } });
  assistLog.querySelectorAll('[data-ms]').forEach(b => b.onclick = async () => {
    try { await answersFor([turns[+b.dataset.ms]]); } catch (err) { subtitle.textContent = err.message; return; }
    const text = replyText(turns[+b.dataset.ms]);
    updateStore(st => { st.manuscript = st.manuscript || { blocks: [], snapshot: {} }; st.manuscript.blocks.push(blankBlock('p', text)); return st; });
    actDone(b, 'Added'); refreshCounts();
  });
  assistLog.querySelectorAll('[data-reference]').forEach(b => b.onclick = () => {
    const i = +b.dataset.reference, t = turns[i];
    if (!t?.reference) return;
    referenceEditor.ensure().then(m => m.addReference(t.reference, id => {
      updateStore(st => { const th = (st.threads || []).find(x => x.messages?.includes(t)) || null; const m = th?.messages.find(x => x === t); if (m) m.referenceSavedId = id; return st; });
      refreshCounts(); drawAssist();
    }, ctx), err => ctx.say(err.message));
  });
  assistLog.querySelectorAll('[data-todo]').forEach(b => b.onclick = () => { addTodo(turns[+b.dataset.todo].text.split('\n')[0].slice(0, 160)); actDone(b, 'Added'); refreshCounts(); });
  // "Remember this" (lib/assistant-notes.mjs rememberReply): the person words the note and presses Remember
  assistLog.querySelectorAll('[data-remember]').forEach(b => b.onclick = () => import('./lib/assistant-notes.mjs').then(m => m.rememberReply(replyText(turns[+b.dataset.remember]), ask)).then(ok => ok && actDone(b, 'Kept in Settings, Assistant notes')));
  const retryLast = () => { const q = assistant.lastQuestion(); assistant.dropLastExchange(); assistIn.value = q; assistSend(); };
  assistLog.querySelectorAll('[data-retry]').forEach(b => b.addEventListener('click', retryLast));
  assistLog.querySelectorAll('[data-allow]').forEach(b => b.addEventListener('click', () => { const a = turns[+b.dataset.allow]?.allow; if (!a) return;
    import('./lib/egress-scope.mjs').then(m => (m.allowOn(a.profile, a.classes) ? retryLast() : ctx.say('That connection is no longer in Settings')), err => ctx.say(err.message)); }));
  assistLog.querySelectorAll('[data-resume]').forEach(b => b.addEventListener('click', () => { assistIn.value = `Continue my previous request: ${assistant.lastQuestion()}. Inspect the saved plan, drafts and tool results first. Reuse completed work, resume unfinished steps, verify the result, and state any observed blockers.`; assistSend(); }));
  assistLog.querySelectorAll('[data-branch]').forEach(b => b.addEventListener('click', () => branchFrom(+b.dataset.branch)));
  tu?.wireTurns(assistLog, turns, turnShell(), ledger);
  assistLog.querySelectorAll('details[data-activity-key]').forEach(d => { d.open = opened.has(d.dataset.activityKey); });
  assistLog.scrollTop = follow ? assistLog.scrollHeight : scrollTop;
  if (follow) requestAnimationFrame(followChatEnd);
  assistLog.querySelectorAll('[data-message-more]').forEach(b => b.onclick = () => {
    const index = Number(b.dataset.messageMore);
    showMenu(b, [{ label: 'Copy', icon: 'copy', run: async () => { try { await navigator.clipboard.writeText(replyText(turns[index])); } catch {} } },
      { label: 'Branch from here', icon: 'branch', run: () => branchFrom(index) }], { align: 'end', matchWidth: false });
  });
  updateChatFind();
  drawnTranscript = { version: getVersion(), first: new WeakRef(assistLog.firstElementChild), busy: assistant.busy() };
}
/** A new conversation that begins at this message; ignored when the project or the conversation has changed meanwhile. */
function branchFrom(index) {
  const id = assistant.currentSession()?.id;
  if (id && assistant.sessions().some(t => t.id === id)) { changeChat(() => assistant.branchSession(id, index)); assistIn.focus(); }
}
function replyText(turn) {
  return chatAnswers.module()?.copiedAnswerText(turn,get()) ?? turn.text;
}
function showChatBlock(turn, block, threadId = assistant.currentSession()?.id) { chatPeek = { turn, block, threadId }; studyPeek = null; toggleAssist(true,'details'); arrange(); assistLog.scrollTop=0; }
async function showResearchRecord(id) { try { await chatAnswers.ensure(); } catch (err) { subtitle.textContent = err.message; return; } const r=researchRecords(get()).find(r=>r.id===id); if(!r)return; chatPeek={turn:0,block:0,threadId:r.threadId,savedBlock:r.block}; studyPeek=null; toggleAssist(true,'details'); arrange(); assistLog.scrollTop=0; }
function chatBlockActions(turns) {
  const add = async record => {
    const project = get().project;
    const { addAnswerRecord } = await import('./lib/chat-content.mjs');
    await withSections('scenarioPapers', () => {
      if (get().project !== project) return;
      updateStore(st => { addAnswerRecord(st, record); return st; });
      refreshCounts();
      drawAssist();
    });
  };
  return {
    add, task: addTodo, details: showChatBlock,
    continue: plan => { if (assistant.busy()) return; chatPeek = null; toggleAssist(true, 'chat'); assistIn.value = `Continue the saved research plan: ${plan.objective}. Read the saved work, reuse completed checks, and finish the remaining steps.`; return assistSend(); },
    // a suggested task from the chat: the same write, check and provenance as the add_task op (the press is the acceptance)
    suggest: async item => (await taskSuggest.ensure()).addSuggested({ text: item.text, link: item.view ? { view: item.view, ...(item.paperId ? { paperId: item.paperId } : {}) } : null }, { model: settings.modelFor('chat')?.model || '', source: 'chat' }),
    preview: p => { const known=libraryIndex(get().papers).find(p); if(known){chatPeek=null;return openStudy(ctx,known.id);}chatPeek={record:p};toggleAssist(true,'details');arrange();assistLog.scrollTop=0; },
    study: id=>{if(get().papers.some(p=>String(p.id)===id))openStudy(ctx,get().papers.find(p=>String(p.id)===id).id);},
    go: (view,paperId)=>{if(paperId&&get().papers.some(p=>p.id===paperId)&&['library','screening','extraction','appraisal','notes'].includes(view))return ctx.openStudyResults(view,paperId);return go(view);},
    refresh: ()=>{refreshCounts();drawAssist();},
    showWrite: b=>showWrite(b),
    decideWrite: async (b,how)=>{const {decideWrite}=await import('./lib/tracked-edit.mjs');updateStore(st=>{if(st.manuscript?.blocks)st.manuscript.blocks=decideWrite(st.manuscript.blocks,b.write,how);return st;});},
    download: (b,button)=>{
      const answers = chatAnswers.module();   // the press came from a block this module drew
      if(b.type==='survival') return answers.downloadSurvivalBlock(b,button);
      if(b.type==='output')return showMenu(button,(b.spec.kind==='chart'?['svg','png','csv','xlsx']:['docx','xlsx','csv']).map(ext=>({label:{docx:'Word',xlsx:'Excel',csv:'CSV',svg:'SVG',png:'PNG'}[ext],icon:`download-${ext}`,run:async()=>{try{const {files}=await answers.outputFiles(get(),b.spec,[ext],{svgToPng});if(!files.length)throw new Error('Export unavailable');await saveFile(files[0].data,`${b.spec.title.replace(/[^\p{L}\p{N} _-]/gu,'').slice(0,80)}.${ext}`);}catch(e){button.textContent='Try again';button.title=e.message;}}})));
      const a=b.artifact||answers.validateArtifact({kind:b.type==='table'?'table':'infographic',title:b.title,subtitle:b.note,sections:[{type:b.type,columns:b.columns,rows:b.rows,items:b.items}]});answers.downloadArtifact(a,button);
    },
    manuscript: (a,button)=>{updateStore(st=>{st.manuscript ||= {blocks:[],snapshot:{}};st.manuscript.blocks.push(...chatAnswers.module().artifactBlocks(a).map(b=>({...b,id:blankBlock('p','').id})));return st;});button.textContent='Inserted';button.disabled=true;refreshCounts();},
    continue: plan=>{chatPeek=null;toggleAssist(true,'chat');assistIn.value=`Continue the research plan: ${plan.objective}. Read the earlier plan and deliverables, resume unfinished steps, and update the plan with actual results.`;assistSend();},
  };
}
/** The panel button is on while the panel is open; the sparkle while it shows the chat. */
function syncPanelButtons() {
  const open = assistOpen();
  topbar.setPressed(open);
  document.getElementById('assist-toggle')?.classList.toggle('on', open && assistTab === 'chat');
  document.getElementById('assist-toggle')?.setAttribute('aria-expanded', String(open && assistTab === 'chat'));
  document.getElementById('flow-help')?.setAttribute('aria-expanded', String(open && assistTab === 'chat'));
}
function toggleAssist(open = !assistOpen(), tab = null, quiet = false) {
  if (assistExpanded && (!open || (tab && tab !== 'chat'))) expandChat(false);
  if (tab) { assistTab = tab; detailsDeferred = false; }
  const wasOpen = assistOpen();
  if (open) inspHeld = false;
  if (open && !wasOpen && split.classList.contains('insp-sheet')) navHistory?.step('sheet', () => toggleAssist(false, null, true)); else if (!open && wasOpen) navHistory?.drop('sheet');
  if (!open && !quiet) {
    inspWanted = false;
    try { localStorage.setItem('lykos.insp', 'closed'); } catch {}
  }
  // One width change for the work, on the press; the pane slides over it
  // (see slidePane). Laid over the work, nothing beneath changes at all.
  if (open) {
    keepPlace(() => { assistEl.hidden = false; if (!wasOpen) slidePane(assistEl, true); arrange(); });
    followFocusScope(); drawAssist();
    if (assistTab === 'chat') assistIn.focus({ preventScroll: true });
  } else if (!assistEl.hidden && !assistEl.dataset.leaving) {
    keepPlace(() => {
      slidePane(assistEl, false, () => { assistEl.hidden = true; arrange(); });
      if (!assistEl.dataset.leaving) assistEl.hidden = true;
      arrange();
    });
  }
  syncPanelButtons();
}

// ---- model actions ---------------------------------------------------------
// The panel is redrawn only when its entries change, not when a running
// action reports progress: a redraw replaces every button, and one between a
// press and its release loses the click. Progress is written in place.
let proposalsDrawn = '';
// Items grouped by the record they concern, in first-seen order; the record is
// named once as the group's heading, not on every row.
function groups(items) {
  const out = new Map();
  for (const it of items) { const g = it.where?.label || ''; if (!out.has(g)) out.set(g, []); out.get(g).push(it); }
  // Items about no record in particular come first, under no heading.
  return [...out].sort(([a], [b]) => (a ? 1 : 0) - (b ? 1 : 0));
}
function drawProposals() {
  if (!aid.aidReady()) {   // nothing is drawn until the actions are here, then the tab draws once
    assistLog.innerHTML = ''; proposalsDrawn = '';
    aid.ensureAid().then(() => { if (assistOpen() && assistTab === 'proposals') drawAssist(); }, aidFailed);
    return;
  }
  const list = aid.aidNow().allEntries();
  const batchEntry = batchOf()?.batchEntryHtml(get()) || '';
  // What each row says is read from its payload against the project now (aid.describeItem), so the key holds it: a task done
  // elsewhere turns its row stale without a new proposal.
  const said = i => { const d = aid.aidNow().describeItem(i, get()); return `${d.label}|${d.stale}`; };
  const key = currentKey + '\n' + (batchOf() ? batchMod.batchEntryKey(get()) : '0.0.0|') + '\n' + list.map(e => `${e.id}:${e.status}:${e.error}:${e.note}:${JSON.stringify(aid.aidNow().acceptResult(e.id))}:${e.items.map(i => `${i.id}${i.state}${i.result || ''}${i.pending ? 'p' : ''}${aid.aidNow().isTicked(e.id, i.id) ? '' : 'u'}${said(i)}`).join(',')}`).join(';');
  if (key === proposalsDrawn && assistLog.querySelector('.aid-entry, .assist-empty')) {
    for (const e of list) if (e.status === 'running') {
      const n = assistLog.querySelector(`.aid-entry[data-e="${e.id}"] .aid-state`);
      if (n) n.lastChild.textContent = e.progress || 'Working';
    }
    return;
  }
  proposalsDrawn = key;
  const keep = assistLog.scrollTop;
  const expandedItems = new Set([...assistLog.querySelectorAll('.aid-item')].filter(row => !row.querySelector('.aid-more')?.hidden).map(row => row.dataset.i));
  if (!list.length) {
    // the page's runs (lib/assist-menu.mjs, as the assistant menu lists them): each files its result here
    const page = pageMenu(currentKey, aid.aidNow().actionsFor(currentKey, currentContext()));
    const acts = [...page.runs.map(a => [a.id, a.label]), ...page.opens.map(o => [`open:${o.click}`, o.label])];
    assistLog.innerHTML = batchEntry + (acts.length
      ? `<div class="assist-empty"><h3>${esc(REGISTRY[currentKey]?.meta.title || 'Proposals')}</h3>${assistSuggestions({ items: acts, attr: 'data-act', label: 'Model actions' })}</div>`
      : batchEntry ? '' : emptyState({ title: 'No proposals', size: 'inline' }));
    assistLog.querySelectorAll('[data-act]').forEach(b => b.onclick = () => { const id = b.dataset.act; if (id.startsWith('open:')) document.getElementById(id.slice(5))?.click(); else runAid(id); });
    wireBatchEntries();
    return;
  }
  if (!turnUi.ready()) turnUi.ensure().then(() => { proposalsDrawn = ''; if (assistTab === 'proposals') drawAssist(); }, () => {});
  const walkHead = turnUi.module()?.walkHeadHtml(aid.aidNow().openItems(list).length) || '';
  if (!paging.ready()) { paging.ensure().then(() => { proposalsDrawn = ''; if (assistTab === 'proposals') drawAssist(); }, () => {}); return; }
  const { pagedList, wirePagedList, EDITOR_PAGE_SIZE } = paging.module();
  const paged = pagedList('aid-entries', list, { label: 'proposals', size: EDITOR_PAGE_SIZE });
  assistLog.innerHTML = batchEntry + walkHead + paged.items.map(e => {
    const items = e.items.filter(i => i.state !== 'discarded');
    const open = aid.aidNow().openItems([e]).length;
    const meta = [REGISTRY[e.view]?.meta.title, shortModel(e.meta), agoText(e.at)].filter(Boolean).join(', ');
    // A homogeneous proposal is a checklist: the verb once in the head, a check per row (lib/aid.mjs isChecklist).
    if (aid.aidNow().isChecklist(e, get())) return `<div class="aid-entry" data-e="${e.id}" data-checklist>${aid.aidNow().checklistHtml(e, get(), { meta })}${e.note ? `<div class="aid-note">${esc(e.note)}</div>` : ''}</div>`;
    return `<div class="aid-entry" data-e="${e.id}">
      <div class="aid-entry-top">${aid.aidNow().reviewEntryHead({ id: e.id, title: aid.aidNow().entryTitle(e), running: e.status === 'running', canAcceptAll: e.status === 'done' && open > 1, busy: items.some(i => i.pending), pending: open })}${aid.aidNow().entryStatusLine({ id: e.id, meta })}</div>
      ${e.status === 'running' ? `<div class="aid-state"><span class="engine busy"></span>${esc(e.progress || 'Working')}</div>` : ''}
      ${e.status === 'failed' || e.status === 'stopped' ? `<div class="aid-state failed">${esc(e.status === 'stopped' ? 'Stopped' : e.error)}${e.needsModel ? ' <button class="link" data-models>Models</button>' : ''}</div>` : ''}
      ${e.note ? `<div class="aid-note">${esc(e.note)}</div>` : ''}
      ${e.status === 'done' && !items.length ? `<div class="aid-note">Nothing found</div>` : ''}
      ${groups(items).map(([g, rows]) => `${g ? `<div class="aid-group">${esc(g)}</div>` : ''}${uiReviewList({ items: rows.map(it => aid.aidNow().reviewRowHtml(it, get(), { open: expandedItems.has(it.id), group: g })) })}`).join('')}
    </div>`;
  }).join('') + paged.pager;
  wirePagedList(assistLog, 'aid-entries', () => { proposalsDrawn = ''; drawProposals(); assistLog.scrollTop = 0; });
  assistLog.scrollTop = keep;
  wireBatchEntries();
  assistLog.querySelector('[data-walk-all]')?.addEventListener('click', async () => { try { startReview((await turnUi.ensure()).openChanges(get(), aid.aidNow())); } catch (err) { ctx.say(err.message); } });
  assistLog.querySelectorAll('.aid-entry').forEach(el => {
    const e = list.find(x => x.id === el.dataset.e); if (!e) return;
    el.querySelector('[data-stop]')?.addEventListener('click', () => aid.aidNow().stop(e.id));
    el.querySelector('[data-all]')?.addEventListener('click', async () => { if (el.hasAttribute('data-checklist')) await aid.aidNow().acceptTicked(e.id); else await aid.aidNow().acceptAll(e.id); afterAccept(); });
    el.querySelector('[data-undo]')?.addEventListener('click', () => { if (aid.aidNow().undoAccept(e.id)) afterAccept(); });
    // Removing suggested tasks with rows cleared: those are not suggested again (Settings › Tasks can forget them).
    el.querySelector('[data-rm]')?.addEventListener('click', async () => {
      const dismiss = el.hasAttribute('data-checklist') && aid.aidNow().isTaskSuggestion(e) ? aid.aidNow().untickedLabels(e.id) : null;
      if (dismiss) { try { (await taskSuggest.ensure()).dismissSuggestions(dismiss); } catch (err) { subtitle.textContent = err.message; } }
      aid.aidNow().remove(e.id);
    });
    // A tick changes only the primary's count, in place: the row and its focus stay.
    el.querySelectorAll('[data-tick]').forEach(box => box.addEventListener('change', () => {
      aid.aidNow().tick(e.id, box.dataset.tick, box.checked);
      const all = el.querySelector('[data-all]'), n = el.querySelectorAll('[data-tick]:checked').length, label = all?.querySelector('.ui-act-label');
      if (label) label.textContent = label.textContent.replace(/\d+$/, String(n));
      if (all) { all.disabled = !n; all.setAttribute('aria-label', label?.textContent || ''); all.title = label?.textContent || ''; }
    }));
    el.querySelector('[data-models]')?.addEventListener('click', () => openModelSettings());
    el.querySelectorAll('.aid-item').forEach(row => {
      const it = e.items.find(i => i.id === row.dataset.i); if (!it) return;
      row.querySelector('[data-more]')?.setAttribute('aria-expanded', String(!row.querySelector('.aid-more')?.hidden));
      row.querySelector('[data-accept]')?.addEventListener('click', async () => { await aid.aidNow().accept(e.id, it.id); afterAccept(); });
      row.querySelector('[data-discard]')?.addEventListener('click', () => aid.aidNow().discard(e.id, it.id));
      row.querySelector('[data-where]')?.addEventListener('click', () => openStudy(ctx, it.where.paperId, it.where.locator || null));
      row.querySelector('[data-more]')?.addEventListener('click', e => {
        const more = row.querySelector('.aid-more'); if (!more || !more.children.length && String(it.label || '').length < 180) return;
        more.hidden = !more.hidden; e.currentTarget.setAttribute('aria-expanded', String(!more.hidden));
      });
    });
  });
}
// An accepted item changed the project; the view shows it, keeping its place.
function afterAccept() { refreshCounts(); paint(currentKey); }
// The entry for a batch extraction: open its page, or accept its clean proposals after a counted confirmation.
function wireBatchEntries() {
  batchMod?.wireBatchEntry(assistLog, {
    openPatients: () => import('./views/patient-review.mjs').then(m => { m.setReviewTab('review'); return go('patients'); }, err => { console.warn('[page]', err); subtitle.textContent = `Could not open Patient data: ${err.message}`; }),
    openTable: async id => { (await viewOf('extraction')).setTemplate(id || 'default'); go('extraction'); },
    done: afterAccept,
  });
}

/** Runs a model action of the current view on what is in front of the person now. */
function runAid(id, context = currentContext()) {
  heldSelection = '';
  toggleAssist(true, 'proposals');
  withAid(() => aid.aidNow().run(context.view, id, context));
}
aid.setModelLookup(task => settings.modelFor(task));
aid.onChange(() => { if (currentKey === 'manuscript') VIEWS.manuscript.syncSuggestions(); if (assistOpen()) drawAssist(); else { const n = aidOpen(); if (n != null) document.getElementById('aid-count').textContent = n || ''; } });
document.getElementById('assist-tabs').onclick = e => {
  const b = e.target.closest('[data-tab]'); if (!b) return;
  if (assistExpanded && b.dataset.tab !== 'chat') expandChat(false);
  // Details chosen by hand on a view with none of its own is the panel opened on demand (toggleInspector): the view's next draw leaves it
  if (b.dataset.tab === 'details' && assistTab !== 'details') inspOnDemand = !detailsAvailable(VIEWS[currentKey]);
  detailsDeferred = false; assistTab = b.dataset.tab; syncPanelButtons(); drawAssist(); if (assistTab === 'chat') assistIn.focus();
};
// Arrow keys, Home and End move between the tabs of a tab list and choose the one they reach (the inspector's, the sidebar's).
const tabArrows = sel => e => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  const tabs = [...e.currentTarget.querySelectorAll(sel)].filter(t => t.getClientRects().length);
  const at = tabs.indexOf(document.activeElement); if (at < 0) return;
  e.preventDefault();
  const next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (at + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
  tabs[next].click(); tabs[next].focus();
};
document.getElementById('assist-tabs').onkeydown = tabArrows('[data-tab]');
// The ✦ button: this view's actions, on what is selected or in focus. The
// selection is taken on pointerdown, before the click can move focus off it (the title bar wires that).
function aidMenu(anchor) {
  const context = currentContext();
  if (!aid.aidReady()) { withAid(() => aidMenuAt(anchor, context)); return; }
  aidMenuAt(anchor, context);
}
function aidMenuAt(anchor, context, { attach = null, reads = null } = {}) {
  // One registry says what the assistant does on each page (lib/assist-menu.mjs): runs land in Proposals, questions are sent to the chat.
  const page = pageMenu(currentKey, aid.aidNow().actionsFor(currentKey, context));
  const draft = text => { toggleAssist(true, 'chat'); assistIn.value=text; assistIn.dispatchEvent(new Event('input')); assistIn.focus(); };
  const chatReady = modelConfigured(assistant.sessionProfile(settings.profiles(), settings.modelFor('chat')));
  const ask = text => { toggleAssist(true, 'chat'); assistIn.value = text; assistIn.dispatchEvent(new Event('input')); assistSend(); };
  const runs = [...page.runs.map(a => ({ label: a.label, icon: a.icon, meta: aid.hasModel(a.task) ? '' : 'No model', run: () => runAid(a.id, context) })),
    ...page.opens.map(o => ({ label: o.label, icon: 'checklist', run: () => document.getElementById(o.click)?.click() }))];
  const asks = page.asks.map(text => ({ label: text, icon: 'draft-question', disabled: !chatReady, meta: chatReady ? '' : 'No model', run: () => ask(text) }));
  const create = {label:'Create',icon:'plus',submenu:creationRequests(context).map(({label,icon,text})=>({label,icon,run:()=>draft(text)}))};
  const web = {label:'Search the web…',icon:'search',run:()=>draft('Search public web sources for: ')};
  if (attach) { showMenu(anchor, [{ label: 'Attach', icon: 'paperclip', submenu: attach }, reads, '-', ...runs, runs.length && '-', create, web].filter(Boolean)); return; }   // the composer's add menu (Plane's "+")
  showMenu(anchor, [
    ...runs, runs.length && '-',
    ...asks, asks.length && '-',
    { label: 'Ask about this', icon: 'assistant', meta: '⌘J', run: () => askFocused(anchor) },
    create, web,
  ].filter(Boolean));
}
async function composerMenu(anchor) {
  const context = currentContext();
  let m; try { await aid.ensureAid(); m = await attachPick.ensure(); } catch (err) { ctx.say(err.message); return; }
  const lend = { state: get, say: msg => ctx.say(msg), attach: async (built, key) => (await attachStore.ensure()).attachItem(built, key),
    page: () => ({ title: REGISTRY[context.view]?.meta.title || 'Page', text: [aid.describe(context), VIEWS[context.view]?.assistContext?.() || ''].filter(Boolean).join('\n\n') }) };
  const reads = readsMenu(readsOf(assistant.currentSession()), id => { configureChat({ reads: id }); drawAssist(); });
  aidMenuAt(anchor, context, { reads, attach: m.ATTACH_ITEMS.map(a => ({ label: a.label, icon: a.icon, run: async () => { if (await m.attachBy(a.id, lend)) { toggleAssist(true, 'chat'); assistIn.focus(); } } })) });
}
const configureChat = values => { if (chatHome && assistant.turns().length) assistant.newSession(); assistant.configureSession(values); };   // a home choice: the chat it starts
function composerChoice(anchor, key) {
  const now = modeOf(assistant.currentSession()), list = MODES;
  showMenu(anchor, list.map(m => ({ label: m.label, meta: m.detail, checked: m.id === now, run: () => { configureChat({ [key]: m.id }); drawAssist(); } })), { focusChecked: true, align: 'end', matchWidth: false, minWidth: 260, className: 'menu-described' });
}
const showAidBtn = () => {
  // named for the page it serves; the tooltip says what it holds
  const page = REGISTRY[currentKey]?.meta.title || 'this page';
  topbar.setAid(currentKey !== 'start', `Assistant: ${page}`, 'What the assistant can do on this page (⌘J asks)');
};
// What is in focus changes without a repaint — a row clicked, a cell focused,
// text selected — and an action's subject with it; the button follows.
let aidCheck = 0;
const recheckAid = () => { cancelAnimationFrame(aidCheck); aidCheck = requestAnimationFrame(showAidBtn); };
for (const ev of ['pointerup', 'focusin', 'keyup']) document.getElementById('split').addEventListener(ev, recheckAid);
document.addEventListener('selectionchange', recheckAid);
async function assistSend() {
  if (firstScreen) { sendWaiting = true; return; }   // sent once the project is in
  const text = assistIn.value.trim();
  if (text && askWaitingHere()) { answerAsk({ label: text, other: true }); assistIn.value = ''; assistIn.dispatchEvent(new Event('input')); return; }
  if (!text || (assistant.busy() && chatHome)) return;   // a chat that works takes one waiting message (below); the home screen starts a new chat
  if (chatHome) { chatHome = false; if (assistant.turns().length) assistant.newSession(); }
  let cfg = assistant.sessionProfile(settings.profiles(), settings.modelFor('chat'));
  if (!modelConfigured(cfg)) {
    if (!(attachStore.module()?.attachments()?.length) && await assistant.askLocal(text)) {
      assistIn.value='';assistIn.dispatchEvent(new Event('input'));lastAssistError='';chatFollow=true;drawAssist();
    } else {
      document.getElementById('assist-note').textContent = 'Connect a model for this request. Local options include “show screening counts” and “find study” followed by a title or DOI.';
    }
    assistIn.focus();
    return;
  }
  // Attached items go with this message only; a cloud connection under "local models only" is refused first, so they wait for a local model.
  const sending = attachStore.module()?.attachments() || [];
  if (sending.length) { try { assertRoute(cfg); } catch (err) { lastAssistError = err.message; drawAssist(); return; } }
  // attachments carry their data class; a connection not yet cleared for one asks first (lib/run-preview.mjs)
  for (const a of sending) declare(a.text, a.dataClass);
  try { if (!(cfg = await (await runPreview.ensure()).askBeforeSend(cfg, sending))) return; } catch (err) { lastAssistError = err.message; drawAssist(); return; }
  followFocusScope();
  const told = viewContext(), brief = turnBrief, actionContext = currentContext(), focus = activeFocus(); turnBrief = '';
  // The selection and the attached items went with this message; the next one starts without them.
  heldSelection = '';
  attachStore.module()?.clearAttachments();
  assistIn.value = ''; if(assistant.currentSession())assistant.configureSession({draft:''}); assistIn.dispatchEvent(new Event('input'));
  lastAssistError = '';
  chatFollow = true;
  const opts = { cfg, model: cfg.model, viewContext: told, brief, actionContext, focus, attached: sending.length ? attachStore.module().attachedNotes(sending) : [], fileSource: currentKey === 'files' ? VIEWS.files.assistantSource() : null };
  if (assistant.busy() && assistant.enqueue(text, opts)) { drawAssist(); return; }
  await runTurn(text, opts, assistant.thread().id);
}
// One turn, then the message that waited: sent when the turn ended well or Send now ended it; else given back to the box or the chat's draft.
async function runTurn(text, opts, tid) {
  let msg = null, failed = false;
  const p = assistant.ask(text, { ...opts, threadId: tid });
  drawAssist();
  try { msg = await p; }
  catch (err) { failed = true; if (err?.name !== 'AbortError' && assistant.turns().at(-1)?.status !== 'error') lastAssistError = `Could not reach the model: ${err.message.slice(0, 160)}`; }
  if (get().paperRun?.stages?.some(x => x.status === 'running')) (await paperRunUi.ensure()).turnEnded(runCtx, assistant.turns().filter(m => m.role === 'assistant').at(-1)?.text || '');
  const next = assistant.takeQueued(tid);
  if (next && !failed && (msg ? msg.status !== 'error' : next.now) && assistant.canStart()) { drawAssist(); return runTurn(next.text, next.opts, tid); }
  if (next) {
    if (assistant.currentSession()?.id === tid) { assistIn.value = assistIn.value.trim() ? `${next.text}\n\n${assistIn.value}` : next.text; assistIn.dispatchEvent(new Event('input')); }
    else assistant.appendDraft(tid, next.text);
  }
  drawAssist();
}
document.getElementById('assist-send').onclick = assistSend;
document.getElementById('assist-stop').onclick = () => { assistant.stop(); drawAssist(); };
document.getElementById('assist-close').onclick = () => toggleAssist(false);
document.getElementById('assist-expand').onclick = () => expandChat();
// The chat row's controls by id (the entries of More are real, hidden buttons the row's menu clicks, so they land here too).
const toolsActions = {
  'assist-session': el => showChatHistory(toolsAnchor(el)),
  'assist-model': el => chatModelMenu(toolsAnchor(el)),
  'assist-add': el => composerMenu(el),
  'assist-mode': el => composerChoice(toolsAnchor(el), 'mode'),
  'assist-new': () => { if (!assistExpanded) closeChatHistory(); changeChat(() => assistant.newSession()); assistIn.focus(); },
  // The assistant's saved work is a section of Tables and figures (From the assistant).
  'assist-saved': async () => { (await viewOf('outputs')).openList(); await go('outputs'); view.querySelector('#out-assistant')?.scrollIntoView({ block: 'start' }); },
  'assist-find-open': () => toggleChatFind(true),
  'assist-export': () => exportChat(),
  'assist-rename': () => chatEdit('renameChat'),
  'assist-delete': () => chatEdit('deleteChat'),
  'assist-jump': () => { chatFollow = true; assistLog.scrollTop = assistLog.scrollHeight; },
};
assistEl.addEventListener('click', e => {
  const button = e.target.closest?.(':is(#assist-chat-tools,#assist-composer-tools) button[id]');
  if (button && !button.disabled) toolsActions[button.id]?.(button);
});
document.getElementById('assist-find-close').onclick = () => toggleChatFind(false);
document.getElementById('assist-find-in').oninput = () => { chatFindIndex = 0; updateChatFind(true); };
document.getElementById('assist-find-prev').onclick = () => { chatFindIndex--; updateChatFind(true); };
document.getElementById('assist-find-next').onclick = () => { chatFindIndex++; updateChatFind(true); };
async function exportChat() {
  const t = assistant.currentSession(); if (!t) return;
  try { await answersFor(t.messages || []); } catch (err) { lastAssistError = `Could not export chat: ${String(err.message || err).slice(0, 120)}`; drawAssist(); return; }
  const text = conversationMarkdown(t, { teamName: assistant.sessionTeam()?.name || '', renderMessage: replyText });
  const filename = `${assistant.sessionName(t).replace(/[^\p{L}\p{N}._-]+/gu, '-').slice(0, 70) || 'conversation'}.md`;
  try { await saveFile(text, filename, 'text/markdown;charset=utf-8'); }
  catch (err) { lastAssistError = `Could not export chat: ${String(err.message || err).slice(0, 120)}`; drawAssist(); }
}
function toggleChatFind(on = document.getElementById('assist-find').hidden) {
  document.getElementById('assist-find').hidden = !on;
  if (on) document.getElementById('assist-find-in').focus();
  else { document.getElementById('assist-find-in').value = ''; updateChatFind(); assistIn.focus(); }
}
function updateChatFind(scroll = false) {
  const input = document.getElementById('assist-find-in'), hits = findChatMessages(assistant.currentSession()?.messages || [], input.value);
  chatFindIndex = hits.length ? (chatFindIndex + hits.length) % hits.length : 0;
  document.getElementById('assist-find-count').textContent = input.value.trim() ? hits.length ? `${chatFindIndex + 1} of ${hits.length}` : 'No matches' : '';
  document.getElementById('assist-find-prev').disabled = document.getElementById('assist-find-next').disabled = hits.length < 2;
  assistLog.querySelectorAll('[data-turn]').forEach(el => {
    const i = Number(el.dataset.turn); el.classList.toggle('chat-match', hits.includes(i));
    el.classList.toggle('chat-match-current', hits[chatFindIndex] === i);
  });
  if (scroll) assistLog.querySelector('.chat-match-current')?.scrollIntoView({ block: 'center' });
}
document.getElementById('assist-find-in').onkeydown = e => {
  if (e.isComposing) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); toggleChatFind(false); }
  else if (e.key === 'Enter') { e.preventDefault(); chatFindIndex += e.shiftKey ? -1 : 1; updateChatFind(true); }
};
// While the chat fills the window the title bar is its head (one row): its name opens the history, New chat, Collapse and More (Saved comes back with
// the page's head); collapsing gives the page's head back.
const chatHead = (name = 'New chat', canExport = false) => ({ saveShown: false, title: name, tip: '', status: null, view: null, viewSteady: false, pageSwitch: null, pageBack: null, crumbs: null, nav: [], titleMenu: a => showChatHistory(a), titleNoun: 'chat', moreIcon: false, checks: [],
  acts: [{ id: 'chat-new', label: 'New chat', icon: 'plus', role: 'quiet', plain: true, presence: 'reserve', run: () => toolsActions['assist-new']() }, { id: 'chat-collapse', label: 'Collapse chat', icon: 'collapse', role: 'quiet', plain: true, presence: 'reserve', run: () => expandChat(false) }],
  overflow: CHAT_MENU.map(e => ({ id: `${e.id}-top`, label: e.label, danger: e.danger, disabled: e.id === 'assist-export' && !canExport, run: () => toolsActions[e.id]() })) });
let pageHead = null, linkBack = null;   // linkBack: { key, title, at: the first page title shown after the link }
// linkReturn: where "Open study page" was pressed (the page, its focused row, the study open in Details), put back by its Back (5 Dec 2026,
// Başar: Back from a study's page landed on the top of Patient data with Details closed, the row he was on lost)
let linkReturn = null, pendingPeek = null;
const backToLink = () => {
  const to = linkBack.key, r = linkReturn?.from === to ? linkReturn : null;
  linkReturn = null;
  if (r?.focus?.participantId) VIEWS[to]?.reveal?.(r.focus.participantId, { keep: true });
  if (r?.peek) pendingPeek = { ...r.peek, view: to };
  if (navHistory?.lastStep() === 'view') history.back(); else go(to, { fromHistory: true });
};
function linkPageBack(offered) {
  if (!linkBack || offered.nav?.length) return null;   // Files' path keeps its own chevrons
  linkBack.at ??= offered.title;
  return offered.title === linkBack.at ? { label: `Back to ${linkBack.title}`, run: backToLink } : null;
}
/** The title bar's state for a page declaration (pageOf): every key, so a set() leaves nothing of the page before. Files declares its path and history. */
const headOf = (offered, section = null) => {
  // A row's sections take the title bar's view switch, always in the same place, so a peer's own switch never takes it away and the way back
  // stays where it was pressed (owner, 6 Dec 2026: "when clicked to explorer the top bar changes and it feels weird"). A page with a switch of
  // its own shows it one level down, in the page's switch row under the title bar (drawPageSwitch). Over five sections the row is a menu on
  // the title, as before; a page whose title is already a picker then lists the sections in More.
  const sectionView = section?.view || null, sectionMenu = section && !sectionView ? section.act : null;
  const ownView = offered.view || null, pageSwitch = sectionView && ownView ? ownView : null;
  const titleMenu = offered.titleMenu || (sectionMenu ? sectionMenu.run : null);
  const sectionMore = sectionMenu && offered.titleMenu ? section.items : [];
  return {
    saveShown: true, title: offered.title, tip: '', crumbs: offered.crumbs || null, nav: offered.nav || [], titleMenu, titleNoun: offered.titleMenu ? offered.titleNoun || '' : sectionMenu ? 'section' : '', moreIcon: false,
    status: offered.status || null, view: sectionView || ownView, viewSteady: !!sectionView, pageSwitch, pageBack: linkPageBack(offered) || offered.back || null,
    acts: !pageSwitch && ownView?.actions?.length ? [...ownView.actions, ...(offered.actions || [])] : offered.actions, overflow: sectionMore.length ? [...sectionMore, ...(offered.overflow?.length ? ['-', ...offered.overflow] : [])] : offered.overflow, find: offered.find || null,
  };
};
let panelBeforeChat = null;   // the panel's tab before the full chat
function expandChat(on = !assistExpanded) {
  if (on && !assistExpanded) panelBeforeChat = assistOpen() ? assistTab : null;
  closeChatHistory(); dockedHistory = null; assistExpanded = on;
  if (!on) chatHome = false;
  if (on) topbar.setBack(false);
  topbar.set(on ? chatHead() : pageHead || chatHead());
  split.classList.toggle('chat-expanded', on);
  const b = document.getElementById('assist-expand');
  b.title = on ? 'Collapse' : 'Expand'; b.ariaLabel = on ? 'Collapse chat' : 'Expand chat';
  b.innerHTML = (on ? icon('collapse') : icon('fit')); b.setAttribute('aria-expanded', String(on));
  if (on) { toggleAssist(true, 'chat'); arrange(); drawAssist(); }
  else { document.getElementById('assist-history-dock').hidden = true; if (pagePending) { pagePending = false; paint(currentKey); } arrange(); drawAssist(); }
  fitAssistSoon();
}
// Enter sends; Shift+Enter is a new line.
assistIn.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.stopPropagation(); assistSend(); return; }
  if (/^[1-5]$/.test(e.key) && !assistIn.value && !e.metaKey && !e.ctrlKey && !e.altKey && askWaitingHere()) {
    const choice = assistant.activity().blocks.find(b => b.type === 'choose' && !b.picked)?.choices[+e.key - 1];
    if (choice) { e.preventDefault(); answerAsk({ label: choice.label }); }
  }
});
// Measure once per frame after input or a width change, when the panel has its final width.
let assistFitFrame = 0;
function fitAssistSoon() {
  if (assistFitFrame) return;
  assistFitFrame = requestAnimationFrame(() => {
    assistFitFrame = 0;
    if (!assistIn.clientWidth) return;
    assistIn.style.height = '0px';
    const max = Math.round(innerHeight * 0.35), content = assistIn.scrollHeight + 2;
    assistIn.style.height = `${Math.min(content, max)}px`;
    assistIn.style.overflowY = content > max ? 'auto' : 'hidden';
  });
}
assistIn.addEventListener('input', fitAssistSoon);
watchWidth(assistIn, fitAssistSoon, { now: true });
document.getElementById('assist-toggle').onclick = () => toggleAssist(!(assistOpen() && assistTab === 'chat'), 'chat');
// Laid over the work, the panel closes when the dimmed work is pressed — the
// dimming is the split's own layer, so the press lands on the split itself.
document.getElementById('split').addEventListener('pointerdown', e => {
  if (e.target === e.currentTarget && assistOpen() && getComputedStyle(assistEl).position === 'absolute') toggleAssist(false);
});
// Pressing into the panel moves focus into the chat box, which drops the page's
// selection; take it first, so "this" in a question still means what was selected.
const holdPageSelection = () => {
  const sel = getSelection?.();
  const text = selectedContextText(sel);
  if (text && !assistEl.contains(sel.anchorNode)) heldSelection = text;
};
assistEl.addEventListener('pointerdown', holdPageSelection, true);
document.getElementById('assist-toggle').addEventListener('pointerdown', holdPageSelection);
document.addEventListener('selectionchange', () => {
  if (assistOpen() && assistTab === 'chat' && contextSelection() !== notedSelection) assistNote();
});
// ---- Ask about this: attached by a gesture, a row above the composer, sent with the next message only (assistSend); loads on first use ----
const attachStore = lazyModule(() => import('./lib/chat-attach.mjs'), 'the attached items');
wireAsk({ state: get, say: msg => ctx.say(msg), held: () => heldSelection, reader: () => reader.context?.(), view: () => ({ view: currentKey, views: VIEWS }),
  open: () => { heldSelection = ''; toggleAssist(true, 'chat'); assistIn.focus(); }, store: attachStore });
document.addEventListener('lykos-attached', assistNote);
// a study pressed in a figure drawn without an opener (lib/figure.mjs: an evidence map's cell, a flow's box): its page, or the Library
document.addEventListener('lykos:row-sources', e => ctx.showRowSources(e.detail || {}));
document.addEventListener('lykos:open-study', e => { const id = e.detail?.id; if (id && (get().papers || []).some(p => p.id === id)) openStudy(ctx, id, e.detail?.pdf ? { pdf: true } : undefined); });
const openChecks = id => import('./views/evidence-check-dialog.mjs').then(m => m.openQueue(ctx, { id })).then(() => { refreshCounts(); if (currentKey === 'overview') paint(currentKey); }, err => console.warn('[evidence checks]', err.message));
document.addEventListener('lykos:open-check', e => openChecks(e.detail?.id || null));
document.addEventListener('lykos:show-in-library', e => { const id = e.detail?.id; if (id) ctx.openStudyResults('library', id); });
onProjectReplaced(() => attachStore.module()?.clearAttachments());

// The reader's close control is answered here, in the capture phase, so no
// handler or overlay inside the pane can stand between the press and the close.
document.addEventListener('pointerdown', e => {
  if (e.button === 0 && e.target.closest?.('#docpane #close')) { e.preventDefault(); e.stopPropagation(); closeDocument(); }
}, true);

/** Settings > Teams, with the team open for editing when there is one. */
function openTeamSettings(id) { toggleAssist(false); go(id ? `settings:teams:${id}` : 'settings:teams'); }
/** No model yet (Fill): the guided setup over the page, which stays; true once one is added. A ChatGPT sign-in goes to Settings. */
async function connectModel() {
  if (settings.profiles().length) { openModelSettings(); return false; }
  const out = await (await import('./views/settings-connect.mjs')).connectWizard();
  if (!out) return false;
  settings.setProfiles([...settings.profiles(), out.profile]);
  if (out.signIn) { await openModelSettings(); return false; }
  repaintStatus?.(); ctx.say('Connection added');
  return true;
}
async function openModelSettings() {
  toggleAssist(false); await go('settings:models');
  const setup = view.querySelector('#ai-connect');   // no connection yet: the guided setup opens (views/settings-connect.mjs)
  if (setup) setup.click(); else view.querySelector('#ai-profile-pick, #ai-provider')?.focus();
}
function changeChat(fn) {
  chatHome = false;
  if(assistant.currentSession())assistant.configureSession({draft:assistIn.value});
  fn(); assistIn.value=assistant.currentSession()?.draft||'';lastAssistError='';drawAssist();assistNote();repaintStatus?.();
}
function teamReports(turn,i) {
  if(!turn.agents?.length)return '';
  const profiles = settings.profiles();
  const agentModel = agent => shortModel(agent.model, profiles.find(p => p.id === agent.profileId));
  if(turn.agents.every(a=>a.phase==='conversation'))return `<section class="assist-group-replies" aria-label="Team replies">${turn.agents.map(a=>`<article class="assist-group-reply"><div class="meta"><strong>${esc(a.role)}</strong> <span>${esc(agentModel(a))}${a.status==='error'?', failed':''}</span></div>${replyHtml(a.text,a.cites||[],i)}</article>`).join('')}</section>`;
  const agents = turn.agents.map((a, j) => disclosure({ title: `${a.role}: ${a.phase || 'investigation'}`, meta: `${a.status}, ${agentModel(a)}`, attrs: { 'data-activity-key': `team-${i}-${j}` },
    body: `<div class="assist-team-report">${esc(a.text || 'No findings saved.')}</div>` })).join('');
  return `<section class="assist-team">${disclosure({ title: `Team findings (${turn.agents.length})`, attrs: { 'data-activity-key': `team-${i}` }, body: agents })}</section>`;
}
// Rename and Delete (lib/chat-history-panel.mjs)
const chatEdit = (how, id) => chatHistory.ensure().then(m => m[how](id, { get, assistant, ask, confirmAsk, changeChat, drawAssist }), err => ctx.say(err.message));
async function showChatHistory(anchor) {
  let panel; try { panel = await chatHistory.ensure(); } catch (err) { ctx.say(err.message); return; }
  const identity = get().project;
  const valid = id => get().project === identity && assistant.sessions().some(t => t.id === id);
  dockedHistory = panel.openChatHistory(anchor, {
    dock: document.getElementById('assist-history-dock'),
    sessions: assistant.sessions, activeId: () => assistant.currentSession()?.id,
    teamName: t => (get().modelTeams || []).find(team => team.id === t.teamId)?.name || '',
    describe: t => t.teamId ? (get().modelTeams || []).find(team => team.id === t.teamId)?.name || 'Team unavailable' : shortModel(t.modelOverride || t.model || '', settings.profiles().find(p => p.id === t.profileId)),
    running: id => assistant.runningSessions().some(t => t.id === id),
    select: id => { if (valid(id)) { changeChat(() => assistant.selectSession(id)); assistIn.focus(); } },
    create: () => { if (get().project === identity) { changeChat(() => assistant.newSession()); assistIn.focus(); } },
    rename: id => chatEdit('renameChat', id),
    archive: (id, archived) => { if (valid(id)) changeChat(() => assistant.archiveSession(id, archived)); },
    remove: id => chatEdit('deleteChat', id),
  });
}
const cfgForTeam=team=>{const cfg=settings.profiles().find(p=>p.id===team.leadProfileId)||{};return {...cfg,model:team.leadModel||cfg.model};};
function chatModelMenu(anchor) {
  const identity = get().project, chatId = assistant.currentSession()?.id;
  const refresh = () => { drawAssist(); repaintStatus?.(); };
  const valid = () => get().project === identity && assistant.currentSession()?.id === chatId;
  const team = assistant.sessionTeam(), profiles = settings.profiles();
  const teamRoute = (member = null) => {
    const id = member?.profileId || team.leadProfileId;
    const p = profiles.find(p => p.id === id) || {id,provider:'',model:''};
    const cfg = {...p,model:(member ? member.model : team.leadModel)||p.model,effort:(member ? member.effort : team.leadEffort)||''};
    return quickModelItems(cfg, {profiles,change:route=>{
      if (!valid()) return;
      updateStore(s=>{const saved=s.modelTeams?.find(t=>t.id===team.id);if(!saved)return s;
        if(member){const m=saved.members.find(m=>m.id===member.id);if(m)Object.assign(m,{profileId:route.profileId,model:route.model,effort:route.effort});}
        else Object.assign(saved,{leadProfileId:route.profileId,leadModel:route.model,leadEffort:route.effort});return s;});refresh();
    }});
  };
  // The chat's own budget: a popover anchored where the menu was (DIALOGS §4.2); its defaults are rows of Settings > AI > Models.
  const budget = assistant.sessionBudget();
  const budgetItem = {label:'Chat budget',meta:`${budget.calls} calls`,run:async()=>{ let panel; try { panel = await chatBudget.ensure(); } catch (err) { ctx.say(err.message); return; } await panel.openChatBudget(anchor,{budget,say:ctx.say,valid,refresh,nextMessage:nextMessageContext,cfg:team?cfgForTeam(team):assistant.sessionProfile(profiles,settings.modelFor('chat')),save:next=>{
    if (!valid()) throw new Error('The open chat changed. Open its budget again.');
    configureChat({budget:next}); refresh(); return 'Budget saved';
  }}); }};
  if (team) {
    const lead = cfgForTeam(team);
    const memberModel = member => {
      const profile = profiles.find(p => p.id === member.profileId);
      return shortModel(member.model || profile?.model, profile) || 'Unavailable';
    };
    showMenu(anchor,[{label:'Coordinator',meta:shortModel(lead.model, lead),submenu:teamRoute()},
      {label:'Members',submenu:team.members.map(m=>({label:m.role,meta:memberModel(m),submenu:teamRoute(m)}))},
      {label:'Edit team',run:()=>openTeamSettings(team.id)},
      {label:'Change team',run:()=>teamMenu(anchor,{manage:()=>openTeamSettings(),choose:t=>{if(valid()){configureChat({teamId:t.id,profileId:null,modelOverride:null,effort:''});refresh();}}})},
      {label:'Use a single model',run:()=>{configureChat({teamId:null,profileId:team.leadProfileId,modelOverride:team.leadModel||null,effort:team.leadEffort||''});refresh();}},
      '-', budgetItem,
      {label:'Manage connections',run:openModelSettings}]); return;
  }
  const cfg = assistant.sessionProfile(profiles,settings.modelFor('chat'));
  const change = route=>{if(valid()){configureChat({profileId:route.profileId,teamId:null,modelOverride:route.model,effort:route.effort});refresh();}};
  const own = !assistant.currentSession()?.profileId&&!assistant.currentSession()?.modelOverride&&!assistant.currentSession()?.effort;
  Promise.all([import('./lib/model-recommend.mjs'), import('./lib/menu-search.mjs')]).then(([m, find]) => { const [items, opts, search] = m.modelMenu({ cfg, mode: modeOf(assistant.currentSession()), routes: get().settings?.models?.routes || {}, chatRoute: settings.modelFor('chat') || {},
    profiles: profiles.filter(p => modelConfigured(p) && !isJev(p)), quick: quickModelItems(cfg,{profiles,change}), use: change, tail: [
    ...(cfg.provider==='chatgpt'?[{label:'Manage ChatGPT usage',run:()=>openChatGptUsage()}]:[]),
    {label:'Use chat task default',checked:own,run:()=>{configureChat({profileId:null,teamId:null,modelOverride:null,effort:''});refresh();}},
    {label:'Use model team',run:()=>teamMenu(anchor,{manage:()=>openTeamSettings(),choose:t=>{if(valid()){configureChat({teamId:t.id,profileId:null,modelOverride:null,effort:''});refresh();}}})},
    '-', budgetItem, {label:'Manage connections',run:openModelSettings}] });
    const menu = showMenu(anchor, items, opts); if (search) find.addSearch(menu, 'Search models'); }, err => ctx.say(err.message));
}
function bottomModelMenu(anchor, line = null) {
  const identity=get().project, profiles=settings.profiles();
  const taskItems = ([task, label]) => {
    const cfg = settings.modelFor(task);
    return { label, meta: shortModel(cfg.model, cfg) || 'None', submenu: [
      ...quickModelItems(cfg,{profiles,change:route=>{if(get().project===identity){settings.setTaskRoute(task,route);drawAssist();repaintStatus?.();}}}),
      {label:'Use task default',checked:!get().settings?.models?.routes?.[task],run:()=>{if(get().project===identity){settings.setTaskRoute(task,null);drawAssist();repaintStatus?.();}}},
    ] };
  };
  showMenu(anchor,[{label:'Change this chat',...(line?.text?{meta:line.text}:{}),run:()=>chatModelMenu(anchor)},
    {label:'Models for this project',submenu:settings.TASKS.map(taskItems)},
    ...(line?.plan?[{label:'Plan usage',run:()=>shellState.planUsageMenu?.(anchor)}]:[]),
    {label:'Manage connections',run:openModelSettings}]);
}

const ctx = {
  go,
  // Patient data at one patient's row (the study's Details list its patients, lib/study.mjs)
  openPatient: id => import('./views/patients.mjs').then(m => { m.reveal(id); return go('patients'); }, err => { subtitle.textContent = `Could not open Patient data: ${err.message}`; }),
  runModelAction: (id, context) => runAid(id, { ...currentContext(), ...context }),
  say: msg => { subtitle.textContent = msg || ''; },
  // A list that redraws only its rows (a filter) keeps the page's count in the title bar: the status slot is reserved, so nothing moves.
  status: s => { topbar.set({ status: s || null }); },
  // The Files view reports what it shows (where, size, modified) and, when its tabs change, redraws the title and its More without a repaint.
  detail: text => { if (currentKey === 'files') subtitle.textContent = text || ''; },
  // A view whose head changes without a repaint (a workflow's Run becoming Stop as its run starts) has its page() read again and the title bar drawn.
  chrome: () => {
    const v = VIEWS[currentKey]; if (typeof v?.page !== 'function') return;
    pageHead = headOf(pageOf(v, ctx.rerender, { single: !!v.list?.inBar && pagedSingle }), rowSection(currentKey));
    if (!assistExpanded) topbar.set(pageHead);
  },
  fileChrome: () => {
    if (currentKey !== 'files') return;
    pageHead = headOf(pageOf(VIEWS.files, ctx.rerender));
    if (!assistExpanded) topbar.set(pageHead);
  },
  openFileNote: async note => { if (note.source?.kind === 'paper') { if (get().papers.some(p => p.id === note.source.paperId)) openDocument(note.source.paperId); return; } if (note.source?.kind === 'workflow') { (await viewOf('workflows')).restoreNavigation({workflow:note.source.workflowId}); go('workflows'); return; } await (await viewOf('files')).openNote(note); go('files'); },
  openModelSettings,
  connectModel,
  openTeams: id => openTeamSettings(id),
  openProposals: () => toggleAssist(true,'proposals'),
  openChat: () => { toggleAssist(true, 'chat'); drawAssist(); },
  openReporting: async section => { (await viewOf('reporting')).select(section); go('reporting'); },
  showResearchRecord,
  helpWorkflow: () => { if (assistOpen() && assistTab === 'chat') { toggleAssist(false); return; } toggleAssist(true, 'chat'); assistIn.value = 'Help me edit this workflow. Propose changes for me to review.'; assistIn.focus(); assistNote(); },
  rerenderSoon: key => paintSoon({ only: key }),
  rerender: msg => { paint(currentKey); if (msg) subtitle.textContent = String(msg); },
  // A view that redraws only its rows (a filter) gives them the table fitting a paint would.
  fitRows: root => numericColumns(root),
  refreshCounts,
  refreshList: () => refreshList(),
  // Focus mode: the document alone. The view says when (Notes' Focus); leaving the view ends it.
  // A single-pane window shows the list or the item: a view that opens an item (a new note) or empties the selection says which.
  openItem: () => { pane = 'detail'; }, showList: () => { pane = 'list'; },
  focus: on => { if (!!on === listFocus) return; listFocus = !!on; plist.hidden = listFocus || !VIEWS[currentKey]?.list; plistGrip.hidden = plist.hidden || plist.hasAttribute('data-index'); arrange(); if (!listFocus) refreshList(); },
  onKey: fn => { keyHandler = fn; },
  openDocument,
  closeDocument,
  enlargeDocument,
  get documentLarge() { return docLarge; },
  openPaper: () => openPaper,
  // A study named in a table or figure: its record in Details.
  // Details, shown and redrawn now, whatever the panel was showing.
  showChatBlock: (turn, block, threadId) => showChatBlock(turn, block, threadId),
  openDetails: () => { toggleAssist(true, 'details'); arrange(); },
  // The open document's notes and suggested values are Details sections (views/reader.mjs inspect): redraw them when they change.
  refreshDetails: () => { if (assistOpen() && assistTab === 'details') drawDetails(); },
  openAssistantSession: id => { changeChat(() => assistant.selectSession(id)); toggleAssist(true, 'chat'); },
  // A row of a study's "In this review": the view, at this study (`item`: the screening stage or the analysis the row names).
  openStudyResults: async (key, id, item) => {
    if (item === 'page') linkReturn = { from: currentKey, focus: VIEWS[currentKey]?.focus?.() || null, peek: studyPeek ? { ...studyPeek } : null };
    const v = await viewOf(key);
    if (['library', 'extraction', 'appraisal', 'screening'].includes(key)) v.focusPaper(id, key === 'appraisal' && item ? { domain: item } : item);
    else if (key === 'notes') v.openPaperNotes(id);
    else if (key === 'outputs') v.openOutput(item);
    else v.select?.(item ?? id);
    await go(key);
    pane = 'detail';
    openStudy(ctx, id);
  },
  showStudy: (id, hasDoc) => { studyPeek = { id, hasDoc }; noteStudyLanding(id); if (currentKey === 'library') paint('library'); if (assistExpanded) { assistTab = 'details'; topbar.set({ ...chatHead('Study'), pageBack: { label: 'Back to chat', run: closeStudyPeek } }); drawAssist(); } else { toggleAssist(true, 'details'); arrange(); } assistLog.scrollTop = 0; },
  // a row built from the articles: its studies, the values used and their proofs (lib/row-sources.mjs)
  showRowSources: peek => { if (!peek?.ids?.length) return; rowPeek = { ...peek, page: 1 }; studyPeek = null; chatPeek = null; detailPaging.reset(); if (assistExpanded) { assistTab = 'details'; topbar.set({ ...chatHead('Row'), pageBack: { label: 'Back to chat', run: closeStudyPeek } }); drawAssist(); } else { toggleAssist(true, 'details'); arrange(); } assistLog.scrollTop = 0; },
  // The record just selected shows in Details, unless the panel was closed on purpose.
  showDetails: () => { if (assistOpen() ? true : inspWanted && !inspHeld && !split.classList.contains('insp-over')) { toggleAssist(true, 'details'); arrange(); } },
};

// The rail's counts are worked out once per change of what they read (and at most a minute old, for counts that follow the date): a page drawn
// again, or a menu opened, reads them from here. They were worked out on every paint (the guide's steps alone 6 ms on a large review). A count
// that declares its sections (views/registry.mjs `sections`; memo-sections.test.mjs fails one that reads another) is kept by those sections'
// versions (store.sectionsVersion); one with none is kept by the project's version.
const countAt = (k, state) => { const d = REGISTRY[k].sections; return d ? sectionsVersion(...(typeof d === 'function' ? d(state) : d)) : getVersion(); };
let countsAt = '', counts = new Map();
function refreshCounts() {
  if (firstScreen) return;
  const state = get();
  wakeAid();
  const key = `${projectGeneration()}|${Math.floor(Date.now() / 60e3)}`;
  if (key !== countsAt) { countsAt = key; counts = new Map(); }
  for (const k of [...order(), ...FOOTER]) {
    // Library also starts the project's watched import folder from its count.
    if (!RAIL_COUNTS.has(k) && k !== 'library') continue;
    const at = countAt(k, state);
    if (counts.get(k)?.at !== at) { try { counts.set(k, { at, n: REGISTRY[k].count?.(state) ?? 0 }); } catch (e) { console.warn('[count]', k, e); counts.set(k, { at, n: 0 }); } }   // one failing count never stops the others, the foot's included
    if (!RAIL_COUNTS.has(k)) continue;
    const n = counts.get(k).n;
    const label = typeof n === 'number' ? (n ? num(n) : '') : n || '';
    const badge = document.querySelector(`body > aside :is(#nav, #foot) [data-c="${k}"]`);
    if (badge && badge.textContent !== label) badge.textContent = label;
  }
  // The places' own counts (v1 plan): Papers counts the review's studies, Patients its patients; kept by what they read, as above.
  for (const [row, k, n] of [['papers', 'extraction', st => reviewCounts(st).studies], ['patients', 'patients', st => REGISTRY.patients.count(st)]]) {
    const badge = document.querySelector(`body > aside #nav [data-c="row:${row}"]`);
    if (!badge) continue;
    const id = `row:${row}`, at = countAt(k, state);
    if (counts.get(id)?.at !== at) { try { counts.set(id, { at, n: n(state) }); } catch (e) { console.warn('[count]', id, e); counts.set(id, { at, n: 0 }); } }
    const v = counts.get(id).n, label = v ? num(v) : '';
    if (badge.textContent !== label) badge.textContent = label;
  }
}

/** `settings:<part>` opens Settings at a section (the page's own show* function, called once the page is here). */
const SETTINGS_AT = { teams: 'showTeams', models: 'showModels', mcp: 'showMcp', projects: 'showProjects', project: 'showProject', about: 'showAbout', keyboard: 'showKeyboard' };
let goSeq = 0, navigatingTo = null;
/** The page a key opens, and what it asks of that page once its module is here: 'protocol:ethics' opens that part, 'files:D2:<path>' the file and the
 * flow that settles a drift row, 'library:quality' a check panel, 'submissions:read' the letter. An unknown key is the Overview. */
function planOf(k) {
  const pre = [];
  if (!Object.hasOwn(LOAD, k) && k !== 'mcp' && !/^(protocol|library:|files:|submissions:|settings:)/.test(String(k))) k = 'overview';
  if (k === 'mcp') k = 'settings:mcp';
  if (k.startsWith?.('settings:')) { const [, part, id] = k.split(':'); pre.push(() => VIEWS.settings[SETTINGS_AT[part]](id)); k = 'settings'; }
  if (k.startsWith?.('protocol:')) { const part = k.split(':')[1]; pre.push(() => VIEWS.protocol.select(part)); k = 'protocol'; }
  if (k.startsWith?.('files:')) { const drift = k.slice(6); pre.push(() => VIEWS.files.openDrift(drift)); k = 'files'; }
  if (k.startsWith?.('library:')) { const check = k.split(':')[1]; pre.push(() => VIEWS.library.openCheck(check)); k = 'library'; }
  if (k.startsWith?.('submissions:')) { const part = k.split(':')[1]; pre.push(() => VIEWS.submissions.showPart(part)); k = 'submissions'; }
  // An accuracy review's Analysis is its own view; links to 'analysis' land there.
  if (k === 'analysis' && order().includes('dta')) k = 'dta';
  if (k === 'analysis' && order().includes('umbrella')) k = 'umbrella';
  if (k === 'analysis' && order().includes('nma')) k = 'nma';
  // A qualitative synthesis has Synthesis and Confidence in their places.
  if (k === 'analysis' && order().includes('synthesis')) k = 'synthesis';
  if (k === 'certainty' && order().includes('confidence')) k = 'confidence';
  return { k, pre };
}
// every chart answers the pointer (lib/chart-interact.mjs, loaded with the first chart touched): its records open in the Library
// The assistant opens pages beside the chat and shows where it wrote (lib/assistant-shell.mjs, views/manuscript.mjs showWrite).
// The chat a person is reading stays beside the page the assistant opens (a page may otherwise show its own details there).
const keepChat = async move => { const chat = (assistOpen() || assistExpanded) && assistTab === 'chat'; await move(); if (chat && !(assistOpen() && assistTab === 'chat')) toggleAssist(true, 'chat', true); };
const showWrite = async w => { if (currentKey !== w.view) await keepChat(() => go(w.view)); requestAnimationFrame(() => VIEWS[w.view]?.showWrite?.(w)); };
const assistantShellOpen = page => keepChat(() => go(page));
// lib/assist-turn-ui.mjs: reviewing changes on their pages, the writing handle's acts
const turnShell = () => ({ get, update: updateStore, refreshCounts, repaint: () => { if (currentKey === 'manuscript') paint(currentKey); }, showWrite, keepChat, go,
  openStudy: (id, at) => openStudy(ctx, id, at), aid, afterAccept, say: msg => ctx.say(msg), host: split, redraw: () => { if (assistOpen()) drawAssist(); },
  context: () => { const c = currentContext(); heldSelection = ''; return c; }, withAid, focus: () => assistIn.focus(),
  uncover: () => { if (assistOpen() && getComputedStyle(assistEl).position === 'absolute') toggleAssist(false); },   // a chat laid over the page gives it room
  send: text => { assistIn.value = text; assistIn.dispatchEvent(new Event('input')); assistSend(); } });
const viaTurnUi = fn => turnUi.ensure().then(m => fn(m, turnShell()), err => ctx.say(err.message));
const startReview = changes => viaTurnUi((m, sh) => m.reviewChanges(changes, sh));
const handleAct = id => viaTurnUi((m, sh) => m.handleAct(id, sh));
document.addEventListener('selectionchange', () => {
  if (currentKey !== 'manuscript' && !msHandle.ready()) return;
  const deps = { inPage: n => currentKey === 'manuscript' && !!(n?.nodeType === 1 ? n : n?.parentElement)?.closest?.('#view .mb-edit'), act: handleAct };
  if (msHandle.ready()) msHandle.module().follow(deps); else if (String(getSelection?.() || '').trim()) msHandle.ensure().then(m => m.follow(deps), () => {});
});
setAssistantShell({
  open: async (view, paperId, target = {}) => {
    if (!LOAD[view]) return false;
    const project = get().project;
    let reached = false;
    await keepChat(async () => {
      if (target.document && !readerMod) readerMod = await PANES.reader();
      const page = await viewOf(view);
      if (project !== get().project) return;
      if (target.column && !page.focusCell?.(paperId, target.column)) return;
      if (target.dataset) { page.select(target.dataset); if (page.selected() !== target.dataset) return; }
      if (target.keptResult && !page.selectKeptResult(target.keptResult)) return;
      if (target.slot) page.selectSlot(target.slot);
      if (target.analysisMode) page.select(target.analysisMode);
      if (paperId) {
        if (!get().papers.some(p => p.id === paperId)) return;
        await ctx.openStudyResults(view, paperId, target.column || target.stage);
      } else await go(view);
      if (project !== get().project) return;
      reached = true;
    });
    // A narrow reader needs the space occupied by an overlay inspector.
    if (reached && target.document) openDocument(target.document,target.locator);
    return reached;
  },
  wrote: writes => { if (writes.length) showWrite(writes.at(-1)); },
  arrange: (k, a) => LOAD[k] && viewOf(k).then(m => m.assistArrange?.(a, currentKey === k)),   // lib/chat-tools.mjs arrange_page
  askPerson,
});
let chartsOn = e => { if (!e.target.closest?.('[data-chart-tip],[data-chart-mark],[data-chart-ids],[data-chart-go]')) return; chartsOn = () => {};
  import('./lib/chart-interact.mjs').then(m => m.wireCharts({ first: e, open: ({ ids, label, go: to }) => ids.length ? go('library', { arrive: { kind: 'chart', text: label, hint: '', narrow: true, ids } }) : to && go(to) })); };
for (const t of ['pointerover', 'focusin']) document.addEventListener(t, e => chartsOn(e));
let staleBuild = () => false;   // lib/offline-cache.mjs: two builds met, reload
/** Opens a page. A page that is loaded opens at once, as it always did; one that is not loads first (a second `go` meanwhile wins) and the returned promise ends when it is shown. */
// A page whose last draw took longer than this, or that has not been drawn yet, shows the loading line before it is drawn from a press:
// the draw holds the main thread, so the line is put up at once (no delay) one frame before it. A page known to draw quickly is drawn at
// once, as before. The owner, 28 Nov 2026: "give some loading sense in slowness ... because of the load of the computer ... it feels weird
// or sometimes abrupt": 120 ms let a page measured on a quiet machine freeze without a sign when the machine is busy.
const SLOW_PAINT_MS = 60, paintMs = new Map();
function go(key, opts = {}) {
  // the claims to check open their dialog over the page in view (a notification, a task's link, the MCP's open_check)
  if (key === 'evidence-checks' || String(key).startsWith('evidence-checks:')) { openChecks(String(key).slice(16) || null); return; }
  const plan = planOf(key), seq = ++goSeq;
  navigatingTo = plan.k;
  if (VIEWS[plan.k] && opts.fromNavigation && plan.k !== currentKey && (paintMs.get(plan.k) ?? Infinity) > SLOW_PAINT_MS) {
    pageProgress(split, true, { now: true });
    requestAnimationFrame(() => setTimeout(() => { if (seq === goSeq) goNow(plan, opts); else pageProgress(split, false); }, 0));
    return;
  }
  if (VIEWS[plan.k]) return goNow(plan, opts);
  // Back or Escape may close the menu before its requested page is ready. A later opening is a different visit.
  const visit = drawer && opts.fromNavigation ? drawerVisit : null;
  const current = () => seq === goSeq && (visit === null || visit === drawerVisit);
  transitionPage(visiblePage(), { loading: true }); pageProgress(split, true);
  // a page loaded for the first time is drawn one frame after its line is shown at once (its draw holds the main thread, as above)
  return viewOf(plan.k).then(() => new Promise(done => { if (!current()) return done(); pageProgress(split, true, { now: true }); requestAnimationFrame(() => setTimeout(() => { if (current()) goNow(plan, opts); else pageProgress(split, false); done(); }, 0)); }), err => {
    if (!current() || staleBuild(err)) return;
    console.warn('[page]', plan.k, err);
    pageProgress(split, false);
    subtitle.textContent = `Could not open ${REGISTRY[plan.k]?.meta.title || 'the page'}: ${err.message}`;
    pageFailed(plan.k, err);
  }).finally(() => { if (seq === goSeq) navigatingTo = null; });
}
function goNow({ k, pre }, { fromNavigation = false, arrive = null, fromHistory = false, link = true }) {
  navigatingTo = null;
  pageAsked = true; pagePending = false;   // drawn below
  // a page from the full chat opens alone (owner, 2026-10-24)
  if (assistExpanded) { const tab = panelBeforeChat; expandChat(false); if (tab) toggleAssist(true, tab); else { toggleAssist(false, null, true); inspHeld = true; } }
  closeChatHistory(); dockedHistory = null;
  for (const run of pre) run();
  if (k !== currentKey) saveNow();   // leaving a page writes its edits now, not after the debounce
  // Leaving the Files view with unsaved edits asks first (Save, Don't save, Cancel); the answer arrives later, and the move is made then.
  if (currentKey === 'files' && k !== 'files' && VIEWS.files.hasUnsaved()) { VIEWS.files.confirmLeave().then(ok => { if (ok) go(k, { fromNavigation, arrive, fromHistory, link }); }); return; }
  if (arrive || (arrival && arrival.view !== k)) setArrival(k, arrive);
  // a tab's Back returns here (lib/nav-history.mjs)
  const prev = currentKey; if (prev && k !== prev && !fromHistory) navHistory?.step('view', () => go(prev, { fromNavigation: true, fromHistory: true }));
  // a page reached by a link (not the sidebar, not a Back) offers Back to the page it came from, while its first page shows
  if (fromNavigation || fromHistory || !link) linkBack = null; else if (prev && k !== prev) linkBack = { key: prev, title: REGISTRY[prev]?.meta.title || 'the last page', at: null };
  closeDrawer();
  if (k !== currentKey) { studyPeek = null; rowPeek = null; chatPeek = null; closeUndoStep(); }
  // A repaint keeps its place; moving to another view starts at its top, unless it was left scrolled and is returned to (paintNow).
  const moved = k !== currentKey;
  if (moved) { inspOnDemand = false; listFocus = false; }
  currentKey = k;
  if (fromNavigation) {
    VIEWS[k]?.openList?.();
    if (VIEWS[k]?.list) { listKey = null; enterList = true; pane = 'list'; }
  }
  // Figure findings change what a page shows at navigation, never under a reader's hands (plan §4.15c.7).
  if (k === 'overview' || k === 'outputs') applyFigureResults();
  paint(k);
  if (moved && !returnedTo) view.scrollTop = 0;
  if (pendingPeek) { const p = pendingPeek; pendingPeek = null; if (p.view === k) ctx.showStudy(p.id, p.hasDoc); }
  if (!moved && pre.length && painted === k) transitionPage(visiblePage());
}

const rememberPage = () => {
  if (navigationProject !== null) rememberNavigation(navigationProject, { view: currentKey, ...VIEWS[currentKey]?.navigationState?.() });
};
window.addEventListener('pagehide', rememberPage);
// A figure pass that changed the findings redraws the Overview, unless a field in it has the keyboard. After the watch has applied its
// result (it does so just after telling us), so a redraw never shows the rows it is about to replace.
onFigureNeeds(() => paintSoon({ only: 'overview', unlessField: true }));
// A PRISMA flow drawn while the worker fitted the synthesis table is drawn again with its analysed boxes (lib/flow-analysed.mjs).
document.addEventListener('lykos:flow-boxes', () => paintSoon({ unlessField: true }));
// Redraws nobody asked for join into one, 250 ms after the last and after the open figure pass (opening drew the Overview three times
// in 6 s, 28 Oct 2026). `only`: that view only; `unlessField`/`unlessTyping`: not while a field in the view / any text field is focused.
const BACKGROUND_QUIET = 250, BACKGROUND_LATEST = 3000;
let soon = null;
function paintSoon({ only = null, unlessField = false, unlessTyping = false } = {}) {
  const want = { only, unlessField, unlessTyping };
  if (soon) { clearTimeout(soon.t); soon.wants.push(want); } else soon = { wants: [want] };
  const mine = soon;
  // and once input is still (lib/idle.mjs): run under a moving pointer it held the sidebar's hover (Engineering Notes, 29 Nov 2026)
  soon.t = setTimeout(() => firstPassSettled().then(() => new Promise(r => idle(r, { timeout: BACKGROUND_LATEST }))).then(() => {
    if (soon !== mine) return;
    soon = null;
    // A click has already requested another page. Leave the frame free to load it.
    if (navigatingTo && navigatingTo !== currentKey) {
      for (const want of mine.wants) paintSoon(want);
      return;
    }
    const a = document.activeElement, inField = a && view.contains(a) && a.matches('input,textarea,select'), typing = a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
    if (mine.wants.some(w => (!w.only || w.only === currentKey) && !(w.unlessField && inField) && !(w.unlessTyping && typing)) && VIEWS[currentKey]) paint(currentKey);
  }), BACKGROUND_QUIET);
}

// A redraw never moves a scroller (owner, 31 Oct 2026: "fix those scroll problems permanently"). WebKit, the desktop app's web view, puts a box
// back at its top when the content inside it is replaced; Chromium keeps its place. Every redraw here replaces content (a pager, a filter, a section,
// a list), so on the desktop each sent the page to the top while every test, run in Chromium, passed. Each box's place is kept as it scrolls; a box
// sent to its top when the page changed, with no scroll asked for by code (scrollTop, scrollTo, scrollIntoView, a focus that scrolls) or the person,
// is put back in the mutation's microtask, before the frame is drawn. app/test/scroll-keep.browser.test.mjs holds it.
export function keepScrollOnRedraw(win = globalThis) {
  const doc = win.document, E = win.Element?.prototype, H = win.HTMLElement?.prototype;
  if (!doc || !E || win.__lykosScrollKeep) return;
  win.__lykosScrollKeep = true;
  const placeOf = new WeakMap(), asked = new Set(), askedAt = new WeakMap();   // a box's last place; the boxes a script scrolled since the last check, and when
  const now = () => win.performance.now();
  let clearing = false;   // a box asked for is passed over by the check of this frame only
  const mark = el => { asked.add(el); askedAt.set(el, now()); if (!clearing) { clearing = true; win.requestAnimationFrame(() => { asked.clear(); clearing = false; }); } };
  const ask = el => { for (let e = el; e; e = e.parentElement) mark(e); if (doc.scrollingElement) mark(doc.scrollingElement); };
  // a place set by number is asked for only when it is the start: a script that holds a pressed row (lib/scroll-hold.mjs) moves its box to a
  // place past the start, and the second after it must not let WebKit's jump to the top through (scroll sweep, 7 Nov 2026)
  for (const k of ['scrollTop', 'scrollLeft']) {
    const d = Object.getOwnPropertyDescriptor(E, k);
    Object.defineProperty(E, k, { ...d, set(v) { if (!(v > 0)) mark(this); d.set.call(this, v); if (v > 0 && placeOf.has(this)) placeOf.get(this).top = this.scrollTop; } });
  }
  for (const k of ['scrollTo', 'scroll', 'scrollBy']) { const f = E[k]; E[k] = function (...a) { mark(this); return f.apply(this, a); }; }
  // a focus or scrollIntoView asks for the boxes it moved, not for every box around it: a focus that scrolled nothing (a query box in view,
  // focused again by AND) let WebKit's jump to the top through for a second (scroll sweep, 7 Nov 2026: Literature's Search sent the page up)
  const moved = (el, run) => {
    const boxes = []; for (let e = el; e; e = e.parentElement) boxes.push([e, e.scrollTop, e.scrollLeft]);
    const se = doc.scrollingElement; if (se && !el.contains?.(se) && !boxes.some(([e]) => e === se)) boxes.push([se, se.scrollTop, se.scrollLeft]);
    const out = run();
    for (const [e, t, l] of boxes) if (e.scrollTop !== t || e.scrollLeft !== l) mark(e);
    return out;
  };
  const into = E.scrollIntoView;
  E.scrollIntoView = function (...a) { if (a[0]?.behavior === 'smooth') { ask(this); return into.apply(this, a); } return moved(this, () => into.apply(this, a)); };
  const focus = H.focus; H.focus = function (o) { return o?.preventScroll ? focus.call(this, o) : moved(this, () => focus.call(this, o)); };
  // the person scrolls with the wheel, a touch, a drag (the scroll bar) or a key that scrolls or moves the focus
  let held = null;
  const byHandOf = new WeakMap();
  const hand = e => {
    const at = now();
    for (let el = e.target; el; el = el.parentElement) byHandOf.set(el, at);
    if (doc.scrollingElement) byHandOf.set(doc.scrollingElement, at);
  };
  for (const t of ['wheel', 'touchstart', 'touchmove']) doc.addEventListener(t, hand, { capture: true, passive: true });
  doc.addEventListener('pointerdown', e => { held = e.target; }, { capture: true, passive: true });
  const release = () => { if (held) byHandOf.set(held, now()); held = null; };
  doc.addEventListener('pointerup', release, true);
  doc.addEventListener('pointercancel', release, true);
  doc.addEventListener('keydown', e => { if (/^(Tab|PageUp|PageDown|Home|End|Arrow\w+| )$/.test(e.key)) hand(e); }, { capture: true, passive: true });
  const intentRemaining = el => Math.max(0, 1000 + Math.max(byHandOf.get(el) ?? -Infinity, askedAt.get(el) ?? -Infinity) - now());
  const meant = el => held === el || intentRemaining(el) > 0;
  // The browser audit presses after the guard is active, including on a pane moved by focus.
  if (win.__lykosPanes) win.__lykosPanes.scrollIntentRemaining = el => held === el ? 1000 : intentRemaining(el);
  doc.addEventListener('scroll', e => {
    const el = e.target === doc ? doc.scrollingElement : e.target;
    if (el?.nodeType !== 1) return;
    const top = el.scrollTop;
    let place = placeOf.get(el);
    if (top === 0) {
      if (place?.redraw && !meant(el)) el.scrollTop = place.top;
      else if (place) { place.observer.disconnect(); placeOf.delete(el); }
      return;
    }
    if (place) { place.top = top; return; }
    if (!(top > 0)) return;
    // Observe only a pane with a scroll position to preserve. Redrawing a sibling,
    // or rendering the shell before the first scroll, requires no scan or layout read.
    const observer = new win.MutationObserver(() => {
      if (!el.isConnected) return;
      const generation = ++place.redraw;
      if (el.scrollTop === 0 && !asked.has(el) && !meant(el)) el.scrollTop = place.top;
      // WebKit can deliver its reset on the next frame.
      win.requestAnimationFrame(() => win.requestAnimationFrame(() => {
        if (place.redraw === generation) place.redraw = 0;
      }));
    });
    place = { top, observer, redraw: 0 };
    placeOf.set(el, place);
    observer.observe(el, { childList: true, subtree: true });
  }, { capture: true, passive: true });
}
if (typeof document !== 'undefined') keepScrollOnRedraw();
// The control the person last pressed (a pointer, or Enter or Space on the focused one), for a repaint to hold where it stands (paintNow).
if (typeof document !== 'undefined') {
  trackPresses(document);
  // and the control stays under the pointer: what the press put above it moves its scroller by as much (lib/scroll-hold.mjs notePress)
  document.addEventListener('click', e => { const check = e.target instanceof Element && notePress(e.target, barsFitNow); if (check) requestAnimationFrame(check); }, { capture: true, passive: true });
}

// Every scrolled box in a view (the page, a settings category list, a table,
// a tree) keeps its place across a repaint. A box is known by its path of
// ids and classes up to the view, state classes left out, so the redrawn box
// is found again even though it is a new element.
const STATE_CLASS = /^(on|open|selected|sel|active|current|fresh|tight|more-below|editing)$/;
const scrollSelector = e => e.tagName.toLowerCase() + [...e.classList].filter(c => !STATE_CLASS.test(c)).map(c => `.${CSS.escape(c)}`).join('');
const scrollKey = (el, root) => { const path = []; for (let e = el; e && e !== root; e = e.parentElement) { path.push(e.id ? `#${e.id}` : scrollSelector(e)); if (e.id) break; } return path.join('<'); };
function snapshotScroll(root) {
  const boxes = [];
  for (const e of root.querySelectorAll('*')) if (e.scrollTop > 0 || e.scrollLeft > 0) boxes.push({ sel: e.id ? `#${CSS.escape(e.id)}` : scrollSelector(e), key: scrollKey(e, root), top: e.scrollTop, left: e.scrollLeft });
  // A disclosure the reader opened stays open across the repaint (a pager or a
  // checkbox inside it must not fold it): each is known by its id or its class
  // and summary; those closed after being open by default stay closed too.
  const details = new Map();
  for (const d of root.querySelectorAll('details')) details.set(detailsKey(d), d.open);
  // and what was pressed, else the first named element in view, to hold where it stood (lib/scroll-hold.mjs)
  return { top: root.scrollTop, left: root.scrollLeft, boxes, details, hold: noteHold(root, pressedNow()) };
}
const detailsKey = d => d.id ? `#${d.id}` : `${d.className}|${d.querySelector(':scope > summary')?.textContent.trim().replace(/\s*\d[\d,.]*\s*$/, '') || ''}`;
function restoreScroll(root, snap) {
  if (!snap) return;
  let opened = false;
  for (const d of root.querySelectorAll('details')) { const was = snap.details?.get(detailsKey(d)); if (was != null && was !== d.open) { d.open = was; opened = true; } }
  if (opened) barsFitNow();   // the rows of a disclosure opened again are fitted before the place goes back (lib/bar-fit.mjs fitNow)
  root.scrollTop = snap.top; root.scrollLeft = snap.left;
  for (const b of snap.boxes) {
    let found = null;
    try { found = [...root.querySelectorAll(b.sel)].find(e => scrollKey(e, root) === b.key); } catch {}
    if (found) { found.scrollTop = b.top; found.scrollLeft = b.left; }
  }
}
let painted = '';   // the view on screen, so a repaint of the same view keeps its scroll
// Each page's place when it was left, by page and the item open in it, so returning shows where the reader was (28 Oct 2026: every page
// came back at its top). The newest PLACES_KEPT places are kept.
const places = new Map(), PLACES_KEPT = 40;
let returnedTo = false;
// A project closing (store.onProjectClose, lightness plan L2, problem 7): the page on screen is unmounted as when it is left, and the shell
// lets go of what it held of the project (places, rail counts), so the next project starts from nothing.
onProjectClose(() => {
  rowOpened.clear();
  const v = VIEWS[painted];
  try { if (painted === 'files' || UNMOUNTS.has(painted)) v?.unmount?.(false); else v?.unmount?.(); } catch (e) { console.warn('[close]', painted, e); }
  painted = ''; places.clear(); counts = new Map(); countsAt = '';
  listPages.reset(); viewPaging.reset(); detailPaging.reset(); listShown = null; listSel = null; listCtl.setItems([]);
});
const placeKey = k => `${k}|${VIEWS[k]?.selected?.() ?? ''}`;
function notePlace(k) {
  if (!k || !view.children.length) return;
  const key = placeKey(k); places.delete(key); places.set(key, snapshotScroll(view));
  if (places.size > PLACES_KEPT) places.delete(places.keys().next().value);
}
// A place the content cannot show yet (a list read in pages, a history still loading) is tried again each frame for two seconds, until
// the reader scrolls or presses something.
let placeChase = null;
const atPlace = (e, top) => e.scrollHeight - e.clientHeight >= top - 1 && Math.abs(e.scrollTop - top) <= 1;
const reached = snap => !snap || (atPlace(view, snap.top) && snap.boxes.every(b => {
  let e = null; try { e = [...view.querySelectorAll(b.sel)].find(x => scrollKey(x, view) === b.key); } catch {}
  return e && atPlace(e, b.top);
}));
function chasePlace(snap) {
  placeChase?.stop();
  if (!snap || reached(snap)) return;
  const until = performance.now() + 2000; let raf = 0;
  const stop = () => { cancelAnimationFrame(raf); placeChase = null; ['wheel', 'pointerdown', 'keydown', 'touchstart'].forEach(t => removeEventListener(t, stop, true)); };
  ['wheel', 'pointerdown', 'keydown', 'touchstart'].forEach(t => addEventListener(t, stop, { capture: true, passive: true }));
  const step = () => { restoreScroll(view, snap); if (reached(snap) || performance.now() > until) stop(); else raf = requestAnimationFrame(step); };
  raf = requestAnimationFrame(step);
  placeChase = { stop };
}
const UNMOUNTS = new Set(['notes', 'imaging', 'workflows', 'manuscript', 'outputs', 'screening', 'appraisal', 'tasks', 'extraction']);   // the pages that give back what they drew outside #view
// ---- arrival (lib/arrive.mjs) -------------------------------------------------
// A "Needs attention" row lands on its page with what is wrong there: the destination narrows its own list to the offending items when
// it can (its arrive() hook, reusing its filter state), and one quiet notice under the page's head says so, with what to do and at most
// one direct action. Leaving the page, Show all or Dismiss ends both; nothing is stored.
function setArrival(k, a) {
  if (arrival) { const was = arrival; arrival = null; VIEWS[was.view]?.arrive?.(null); }
  // `item`: the part of a list page it landed on (Protocol's Eligibility criteria); a notice that narrows nothing is about that part only
  if (a && VIEWS[k]) { const narrowed = VIEWS[k].arrive?.(a) === true; arrival = { view: k, a, narrowed, fixed: false, item: narrowed ? undefined : VIEWS[k].selected?.() }; }
}
function drawArrival(surface, k) {
  const v = VIEWS[k];
  // the view's own filter changed under the notice (a segment, a reset): the notice no longer says what the page shows
  if (arrival.narrowed && v.arrived && !v.arrived()) { arrival = null; return; }
  // another part of the page was picked (Protocol: Eligibility criteria, then Ethics): the notice was about the part it landed on
  if (arrival.item !== undefined && v.selected?.() !== arrival.item) { arrival = null; return; }
  const { a, narrowed } = arrival, fix = a.fix && v.arriveFirst && !arrival.fixed;
  const host = document.createElement('div');
  host.innerHTML = uiNotice({ id: 'arrive', label: 'Needs attention here', text: arrivalText(a, narrowed),
    actions: [fix && { id: 'arrive-fix', label: a.fix, icon: 'chevron-right' }, narrowed && { id: 'arrive-all', label: 'Show all', role: 'quiet' }].filter(Boolean), dismissible: !narrowed });
  const note = host.firstElementChild;
  // A single pane showing the list it narrowed: over that list, under its filters (the page beside it is not on screen). Otherwise
  // under the page's main head: the one the view names (the Library's list, not its Collections column), else its first, with
  // its text where the head's title starts.
  const filters = narrowed && v.list && split.classList.contains('show-list') ? document.getElementById('plist-filter') : null;
  const head = filters ? null : (v.arriveUnder && surface.querySelector(v.arriveUnder)) || [...surface.querySelectorAll('.ui-bar')].find(b => b.dataset.uiBar === 'head' && !b.classList.contains('ui-notice') && !b.closest('dialog,.ui-row,.menu'));   // read, never written: the engine owns the attribute
  const inside = !filters && v.arriveIn && surface.querySelector(v.arriveIn);   // a page with no head over its content: first in it (Notes: the card)
  if (filters) filters.append(note);
  else if (inside) inside.prepend(note);
  else if (head) { head.after(note); note.style.paddingInline = getComputedStyle(head).paddingInline; } else surface.prepend(note);
  const end = () => { setArrival(k, null); paint(k); };
  note.querySelector('#arrive-all')?.addEventListener('click', end);
  note.querySelector('#arrive-dismiss')?.addEventListener('click', end);
  note.querySelector('#arrive-fix')?.addEventListener('click', () => { arrival.fixed = true; v.arriveFirst(a); paint(k); });
}

// With a manuscript or a primary study, a page waits for its checks (lib/progress-gate.mjs) so nothing appears in two steps; a failure is said, retried after 10 s.
let checksWaiting = false, checksFailedAt = 0, checksFailure = '';
const checksFailed = err => { checksFailedAt = Date.now(); checksFailure = err.message; console.warn('[checks]', err.message); };
const sayChecksFailure = () => { if (checksFailedAt && Date.now() - checksFailedAt < 10e3) subtitle.textContent = `${checksFailure}. The page leaves them out.`; };
function holdForChecks() {
  if (!checksNeeded() || Date.now() - checksFailedAt < 10e3) return false;
  if (!checksWaiting) {
    checksWaiting = true;
    ensureChecks().then(() => refreshCounts(), checksFailed)
      .finally(() => { checksWaiting = false; if (VIEWS[currentKey]) { paint(currentKey); sayChecksFailure(); } });
  }
  return true;
}
function paint(k) {
  if (pagePending && assistExpanded && k === currentKey) return;   // under the full chat: drawn when the chat gives way (expandChat)
  const began = performance.now();
  if (soon && k === currentKey) { clearTimeout(soon.t); soon = null; }   // drawn now: a waiting background redraw of it has nothing to add
  try { paintNow(k); } finally { timing(`paint ${k}`, began); paintMs.set(k, performance.now() - began); pageProgress(split, false); releaseSoon(); }
}
/** A page whose module is not here yet shows a line saying so, never an empty body (the first visit to the hosted build waits for its files). */
function pageLoading(k) {
  if (painted === k && view.children.length) return;
  notePlace(painted); painted = '';
  view.innerHTML = '<p class="page-loading" role="status">Loading…</p>';
}
/** A page whose module could not be loaded says so, with Try again (a dropped connection on a first visit leaves the load rejected once). */
// (a module that failed to load stays failed for the page's life in a browser's module map, so Try again reloads the page)
function pageFailed(k, err, again = () => location.reload()) {
  painted = '';
  view.innerHTML = uiNotice({ id: 'page-failed', label: 'Page did not load', text: `${REGISTRY[k]?.meta?.title || 'This page'} did not load${err?.message ? `: ${err.message}` : ''}`, actions: [{ id: 'page-retry', label: 'Try again' }] });
  view.querySelector('#page-retry')?.addEventListener('click', again);
}
function paintNow(k) {
  if (holdForChecks()) return;
  if (k === 'mcp') { VIEWS.settings?.showMcp(); currentKey = k = 'settings'; }
  repaintStatus();
  const v = VIEWS[k];
  if (!v) { if (LOAD[k]) { pageLoading(k); viewOf(k).then(() => paint(k), err => { console.warn('[page]', k, err); if (k === currentKey) pageFailed(k, err); }); } return; }   // (a reload while it loads rejects it)
  // A repaint after an action keeps the view's and each panel's scroll.
  const entering = painted && painted !== k;
  const same = painted === k && view.children.length > 0;
  if (!same) { notePlace(painted); dropRooms(); }   // the page being left, to come back to; the room a press kept at its end goes with it
  // arriving from Needs attention shows its notice under the page's head, so the page opens at its top
  let keep = same ? snapshotScroll(view) : arrival?.view === k ? null : places.get(placeKey(k)) || null;
  returnedTo = !same && !!keep;   // go() leaves a page returned to where it was instead of at its top
  // A menu belongs to the page it was opened on: moving to another view closes it (a title-bar menu would otherwise float over the next page).
  if (!same) closeMenu();
  if (painted === 'files') VIEWS.files.unmount(k === 'files');
  else if (painted === 'dashboard') { if (k !== 'dashboard') VIEWS.dashboard.unmount(); }
  else if (UNMOUNTS.has(painted)) VIEWS[painted].unmount(k === painted);   // true: the same view repaints, so a sub-page it holds stays open
  else if (painted !== k) VIEWS[painted]?.unmount?.();   // a left view's poll stops (Agent work drew into the next view)
  // (All projects opens on the portfolio the next time it is pressed.)
  painted = k;
  // a document closes on moving to a view with no use for it, never on a repaint of the same view
  if (openPaper && !v.usesDocument && !same) closeDocument();
  const keys = order(), activeRail = railOwner(k, keys);
  navButtons().forEach(b => {
    if (b.dataset.k === activeRail) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  subtitle.textContent = '';
  keyHandler = null;
  // A view declares its own shape. 'sheet' pages are a form read top to bottom
  // and render into one ruled surface; everything else fills the frame.
  view.className = 'view' + (v.meta.layout ? ` ${v.meta.layout}` : '');
  // a repaint holds what was just pressed in the page where it stands, else the first thing in view (lib/scroll-hold.mjs)
  const hold = same ? keep.hold : null;
  view.innerHTML = '';
  // The message an action reports is set after the repaint, which clears it. A view's page() declares its head (title, status, view switch,
  // Back, actions, overflow) and the shell's title bar draws it (a view without a page() is a BarSpecError in dev).
  // A view whose list is its page's switch in one pane (list.inBar: Reporting's sections) is told which it is: the list pane, or the title bar.
  pagedSingle = split.classList.contains('single');
  // the list first: a wide list view opens its first item (refreshList), and the head below is that item's (Datasets opened on its first
  // dataset without the dataset's Export and More until another row was pressed, 30 Nov 2026)
  mountList(v, k);
  const offered = pageOf(v, msg => { paint(k); subtitle.textContent = msg || ''; refreshCounts(); }, { single: !!v.list?.inBar && pagedSingle });
  // the page's head, kept so a full-screen chat can stand in the bar and give it back as it was
  pageHead = {
    ...headOf(offered, rowSection(k, keys)), title: k === 'overview' && !projectMode(get()) ? 'New project' : offered.title,
  };
  // another page starts without the last one's list Back; arrange() gives this one its own
  topbar.set({ ...(assistExpanded ? chatHead(assistant.sessionName(assistant.currentSession())) : pageHead), ...(same ? {} : { listBack: false, item: '' }) });
  let surface = view;
  if (v.meta.layout === 'sheet') {
    surface = document.createElement('div');
    surface.className = 'sheet-col';
    view.append(surface);
  }
  viewPaging.draw(k, () => v.render(surface, ctx));
  enhancePageUi(surface);
  rememberPage();
  menuSync();
  showAidBtn();
  arrange();
  // A list view opens with its inspector when there is room to dock it.
  // A view with nothing to show does not open it, and closes it if the last view left it open; the panel button still opens it there.
  // a row's studies stay while the table they came from is shown (its `alive`): another table, Back or another slide drops them
  if (rowPeek?.alive && !rowPeek.alive()) { rowPeek = null; if (assistOpen() && assistTab === 'details') drawDetails(); }
  const hasDetails = detailsAvailable(v);
  // only where the page keeps room for its form beside it (crowding review, 6 Dec 2026: at 1440 px a docked pane left Reporting's counts and
  // Appraisal's questions 480 px and wrapping); a narrower window opens it from the panel button, as before
  if (v.list && hasDetails && inspWanted && !inspHeld && !assistOpen() && !split.classList.contains('insp-over') && roomForAutoDetails()) { toggleAssist(true, 'details'); arrange(); }
  else if (!hasDetails && assistOpen() && assistTab === 'details' && !inspOnDemand && !studyPeek && !rowPeek) { toggleAssist(false, null, true); arrange(); }
  else if (assistOpen()) { const was = assistTab; syncDetailsTab(); if (assistTab !== was) drawAssist(); } else syncDetailsTab();
  // The arrival notice, once the panes are arranged: where it goes depends on whether a single pane shows the list.
  document.getElementById('arrive')?.remove();   // one in the list pane outlives the page's own markup
  if (arrival?.view === k) drawArrival(surface, k);
  numericColumns(surface);
  // a view that moved to a page of its own says where it opens (Tables and figures: an item at its top, the list back at its place): a
  // number, or the place it was handed with the page it left (a copy of the snapshot) given back whole, its open disclosures and inner
  // scrollers with it (scroll sweep, 7 Nov 2026: Back from a figure folded the list's Size and layout, and the figure's row stood 70 px higher)
  const at = v.scrollPlace?.(keep?.top ?? 0, keep && { ...keep });
  if (at && typeof at === 'object') keep = at;
  else if (at != null) { if (keep) keep.top = at; else view.scrollTop = at; }
  // the place goes back on the page as it will be drawn: its rows fitted now, not a frame late (lib/bar-fit.mjs fitNow)
  if (keep) barsFitNow();
  restoreScroll(view, keep);
  // a page given back whole holds what was pressed on it where it stood (what loaded above it meanwhile: Sham's checks, 25 px); a page
  // returned to keeps room at its end when it is now shorter than its place (a resolved notification, 13 px)
  if (at == null) { holdPlace(view, hold); if (!same && keep) placeWithRoom(view, keep.top); }
  else if (typeof at === 'object') holdPlace(view, at.hold);
  // the pressed control is its redrawn copy from here on: a change of width that follows the press (Library opening its inspector) holds it
  if (hold?.pressed) pressedIs(heldElement(view, hold));
  // only a page returned to waits for its content; on a repaint of the same page the view may move its scroll itself (a moved row kept
  // under the pointer), and a chase would pull it back
  if (same) placeChase?.stop(); else chasePlace(keep);
  // The chat follows the current selection.
  if (assistOpen()) followFocusScope();
  refreshCounts();
  if (assistOpen()) drawAssist({ keepTranscript: true });
  if (entering) transitionPage(visiblePage());
  if (!performance.getEntriesByName('lykos:first-view').length) performance.mark('lykos:first-view');
}

// ---- list · detail · inspector ----------------------------------------------
// A view that has items exports `list` ({ title?, items(state), filters?(el,
// refresh), empty? }), `select(id)` and `selected()`; its render() draws the
// selected item, and inspect() gives the inspector's Details for it. A view
// without a list fills the work area as before.
const plist = document.getElementById('plist');
const plistBody = document.getElementById('plist-body');
const plistGrip = document.getElementById('plist-grip');
let listKey = null;            // the view whose list is mounted
let enterList = false;
let listFocus = false;         // a view in focus mode (the document alone): the list pane and its grip are hidden
let pane = 'list';             // single-pane mode: which pane shows
let pagedSingle = false;       // whether the last paint saw one pane (a list.inBar view declares its switch by it)
const listPages = panePages(document.getElementById('plist-pages'), () => { plistBody.scrollTop = 0; refreshList(); });
const listCtl = createList({
  pageKey: (key, id) => listPages.key(key, id),
  body: plistBody, space: document.getElementById('plist-space'),
  onSelect: id => selectItem(id),
  onOpen: () => { if (split.classList.contains('single')) { pane = 'detail'; arrange(); } },
  // Space: the record's PDF beside the list, and Space again puts it away.
  onPreview: id => {
    const p = (get().papers || []).find(x => x.id === id);
    if (!p?.pdf) { subtitle.textContent = 'No PDF for this record'; return; }
    if (openPaper === id) closeDocument(); else openDocument(id);
  },
});

function visiblePage() { return split.classList.contains('show-list') ? plist : view; }

function selectItem(id) {
  const v = VIEWS[currentKey]; if (!v?.list) return;
  if (v.selected?.() === id && !split.classList.contains('single')) return;
  studyPeek = null; rowPeek = null;
  v.select(id);
  listCtl.setSelected(id);
  pane = 'detail';
  // a view whose page already holds the item's panel shows it in place (views/reporting.mjs reselect): the title bar is read again, the page is not
  if (v.reselect?.(id)) { ctx.chrome(); rememberPage(); menuSync(); arrange(); }
  else paint(currentKey);
  transitionPage(view);
  view.scrollTop = 0;
}

let plistActs = new Map();
document.getElementById('plist-head').addEventListener('click', e => { const b = e.target.closest('button[id]'); if (b) plistActs.get(b.id)?.(b); });
function mountList(v, k) {
  // a list that is empty and says so (hideEmpty) leaves the page whole: its empty state stands alone, not beside an empty pane
  if (!v.list || (v.list.hideEmpty && !v.list.items(get()).length)) { plist.hidden = true; plistGrip.hidden = true; listKey = null; return; }
  // `index`: a list that is a page's table of contents (Protocol's parts), not a collection: a fixed narrow column, nothing to resize
  plist.hidden = listFocus; plistGrip.hidden = listFocus || !!v.list.index; plist.toggleAttribute('data-index', !!v.list.index);
  if (listKey !== k) {
    listPages.reset(); listShown = null; listSel = null;
    listKey = k; pane = v.list.inBar ? 'detail' : enterList ? 'list' : v.selected?.() ? 'detail' : 'list'; enterList = false;
    // The rail always names what it lists and counts it; its own actions (add,
    // filter, history) sit at its right, whatever the view. Nothing hides the title.
    const f = document.getElementById('plist-filter'); f.innerHTML = '';
    v.list.filters?.(f, () => { listPages.reset(); refreshList(); paint(currentKey); });
    // the head is one head bar: title, count, and the view's own acts (list.acts: [{ id, label, icon, iconOnly, role, menu, run(button) }])
    const acts = v.list.acts?.(() => { refreshList(); paint(currentKey); }) || [];
    plistActs = new Map(acts.map(a => [a.id, a.run]));
    // a list whose title is a choice (Screening: To decide, Decided, All) declares titleMenu(button, refresh): the title is a picker
    if (typeof v.list.titleMenu === 'function') plistActs.set('plist-title', b => v.list.titleMenu(b, () => { listPages.reset(); refreshList(); paint(currentKey); }));
    plist.toggleAttribute('data-no-acts', !acts.length);
    document.getElementById('plist-head').innerHTML = uiBar({ kind: 'head', label: 'List', id: 'plist-bar', lead: { title: v.list.title || v.meta.title, level: 'h2', id: 'plist-title', ...(typeof v.list.titleMenu === 'function' ? { menu: true } : {}) },
      status: { id: 'plist-count', text: '', ch: 6 }, actions: acts.map(({ run, ...a }) => a) });
    plistBody.scrollTop = 0;
  }
  refreshList();
}

// What the list last drew, and from which view and store version: a store
// update that arrives after a paint already refreshed the list is skipped, and
// items identical to those shown are not drawn again.
let listSig = '', listShown = null, listSel = null, listAt = 0, listHeight;
const ITEM_KEYS = ['id', 'kind', 'title', 'sub', 'year', 'meta', 'path', 'mark', 'markTone'];
// a kept list is the same array; a long one is drawn again, not read through (the words of its rows are made as they are drawn)
const SAME_READ_MAX = 2000;
const sameItems = (a, b) => a === b || (a && b && a.length === b.length && SAME_READ_MAX >= a.length && a.every((x, i) => ITEM_KEYS.every(k => x[k] === b[i][k])));
function refreshList() {
  const v = VIEWS[currentKey]; if (!v?.list || plist.hidden) return;
  listSig = `${currentKey}|${getVersion()}`; listAt = performance.now();
  const items = v.list.items(get()), rows = items.filter(x => !x.group);
  // The rail names what it lists on every refresh: a view whose title follows a section (a getter) is read again here.
  { const t = document.getElementById('plist-title'); (t?.querySelector(':scope > span') || t).textContent = v.list.title || v.meta.title; }   // a title that is a picker keeps its chevron
  plist.toggleAttribute('data-title-duplicate', !v.list.title || v.list.title === (v.heading?.() || v.meta.title));
  // an unnamed, uncounted list is the page's one collection: no pane head (TOPBAR R9)
  plist.toggleAttribute('data-no-head', !v.list.title && v.list.count === false);
  document.getElementById('plist-count').textContent = v.list.count === false ? '' : typeof v.list.count === 'function' ? v.list.count(rows) || '' : rows.length ? num(rows.length) : '';   // a list may count only its own rows (not its tools)
  let sel = v.selected?.();
  // Wide, something is always open (a group label is not an item); single-pane, the list comes first.
  if ((!sel || !rows.some(x => x.id === sel)) && rows.length && !split.classList.contains('single') && pane !== 'list-only') {
    sel = rows[0].id; v.select(sel);
  }
  // the same items with another selection move only the selection
  const shown = listPages.show(items, rows, sel !== listSel ? sel : null, v.list.noun);
  if (!sameItems(shown, listShown) || v.list.rowHeight !== listHeight) {
    listCtl.setItems(shown, sel, v.list.rowHeight);
    if (sel != null && sel !== listSel && rows.length > shown.length) listCtl.setSelected(sel);
  }
  else if (sel !== listSel) listCtl.setSelected(sel, { scroll: false });
  listHeight = v.list.rowHeight;
  listShown = shown; listSel = sel;
  plistBody.querySelector(':scope > .empty-state')?.remove();
  if (!items.length) plistBody.insertAdjacentHTML('afterbegin', emptyState({ title: v.list.empty || 'Nothing here', size: 'inline' }));
}
// A store update refreshes the list at most every LIST_GAP ms: typing in an
// item's detail would otherwise rebuild every item (the screening queue over
// all records) on every frame. The last update is always drawn.
const LIST_GAP = 150;
let listQueued = false;
const listFromStore = () => {
  listQueued = false;
  if (!listKey || listSig === `${currentKey}|${getVersion()}`) return;
  const wait = LIST_GAP - (performance.now() - listAt);
  if (wait > 0) { listQueued = true; setTimeout(() => requestAnimationFrame(listFromStore), wait); return; }
  refreshList();
};
subscribe(() => { if (listKey && !listQueued) { listQueued = true; requestAnimationFrame(listFromStore); } });

function backToList() { pane = 'list'; arrange(); listCtl.focus(); transitionPage(plist); }

// Which panes show, by the room the work area actually has: one pane (list or
// item) when two would not fit; the inspector docked while the item keeps
// 520px beside it, laid over the work when not, a sheet when even that is tight.
const INSP_W = 360;   // research-views.css .assist width (v1 plan: one 360 px right pane)
const ITEM_MIN = 520;   // the item beside a docked inspector
const ITEM_READ = 360;  // the item beside the list at all
const SINGLE_BELOW = 720;  // one pane below this work-area width, whatever the list's width
const ITEM_AUTO = 720;  // the item beside a pane that opens by itself (a pressed panel button docks it down to ITEM_MIN)
function roomForAutoDetails() {
  const W = split.getBoundingClientRect().width, listW = plist.hidden ? 0 : plist.hasAttribute('data-index') ? INDEX_W : (plist.getBoundingClientRect().width || LIST_MIN);
  const docW = docpane.hidden || docpane.dataset.leaving != null ? 0 : docWidth(W);
  return !W || W - listW - docW - INSP_W >= ITEM_AUTO;
}
const LIST_MIN = 240;   // the resizable collection list (workspace.css)
/** The document pane's width as set (--doc-w, or 42%), within its CSS limits. */
function docWidth(W) {
  const set = docpane.style.getPropertyValue('--doc-w').trim();
  const w = set.endsWith('%') ? W * parseFloat(set) / 100 : parseFloat(set) || W * 0.42;
  return Math.max(300, Math.min(w, W * 0.68));
}
let inspOnDemand = false;   // the panel was opened by hand on a view with no details of its own
/** Whether a view has Details to show now (a peeked study counts). */
function detailsAvailable(v) {
  if (studyPeek || rowPeek || chatPeek) return true;
  if (reader.inspect?.().length) return true;
  if (typeof v?.inspect !== 'function') return false;
  try { return detailPaging.draw(currentKey, () => (v.inspect(ctx) || []).length > 0, { probe: true }); } catch { return false; }
}
/**
 * Whether Details would show anything here: the page's parts or a peek, "Select a record" on a list with nothing chosen, or (nothing chosen)
 * the deliverables and the comments that mention the reader. A page with none of these (Overview, Protocol, Citation chasing) does not offer
 * the tab: the panel opens on Proposals there instead of saying "No details" (6 Dec 2026).
 */
function detailsOffered(v = VIEWS[currentKey]) {
  if (detailsAvailable(v)) return true;
  if ((v?.inspect || v?.list) && !viewPick(v)) return true;
  if (conversationArtifacts(get()).length) return true;
  if (!(get().comments?.length || Object.keys(get().manuscript?.comments || {}).length)) return false;
  if (!commentsPane.ready()) return true;
  try { return !!commentsPane.module().mentionsSection(() => {}); } catch { return true; }
}
/** The Details tab is hidden where it has nothing; a panel left on it there shows Proposals, and Details again on the next page that has some
 *  (unless the reader chose a tab in between). */
let detailsDeferred = false;
function syncDetailsTab() {
  const tab = document.querySelector('#assist-tabs [data-tab="details"]'); if (!tab) return;
  const none = !assistExpanded && !detailsOffered();
  tab.hidden = none;
  if (none && assistTab === 'details') { assistTab = 'proposals'; detailsDeferred = true; }
  else if (!none && detailsDeferred && assistTab === 'proposals') { assistTab = 'details'; detailsDeferred = false; }
}
let inspWanted = true;
try { inspWanted = localStorage.getItem('lykos.insp') !== 'closed'; } catch {}
let detailShown = false;
function arrange() {
  const W = split.getBoundingClientRect().width; if (!W) return;
  if (assistExpanded) {
    plist.style.removeProperty('--docked-list-max');
    split.classList.remove('single', 'show-list', 'show-detail', 'insp-over', 'insp-sheet');
    topbar.setPressed(true); return;
  }
  const hasList = !plist.hidden;
  // Widths as set, not as shown: a pane single-pane mode hides still counts,
  // so the choice below cannot flip back and forth as it hides and shows them.
  const docW = docpane.hidden || docpane.dataset.leaving != null ? 0 : docWidth(W);
  const index = plist.hasAttribute('data-index');
  const listW = !hasList ? 0 : index ? INDEX_W : Math.min(Math.max(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--list-w')) || 320, LIST_MIN), W * 0.46);
  // One pane when the item would be left narrower than it can be read.
  // Two panes from a 720 px work area (Başar's 1100 px window leaves 860): a row selected in the list always shows its item beside it
  // (6 Dec 2026, Protocol and Analyses showed a selected row with its content nowhere at 1100 x 717).
  const single = hasList && (W < SINGLE_BELOW || W - listW - docW < ITEM_READ);
  split.classList.toggle('single', single);
  split.classList.toggle('show-list', single && pane === 'list');
  split.classList.toggle('show-detail', single && pane !== 'list');
  if ((single && pane !== 'list') !== detailShown) { detailShown = !detailShown; if (detailShown) navHistory?.step('detail', backToList); else navHistory?.drop('detail'); }
  // one pane, the detail: a Back, the title names the item under its list (not where showsItem() is false); list.inBar has no Back (its switch navigates)
  const inBar = !!VIEWS[currentKey]?.list?.inBar;
  // A page about every item (Appraisal's grid and charts: showsItem() false) is a sibling of the list's page, not an item under it: no Back,
  // so its title bar is the same as its siblings' (6 Dec 2026: a Back appeared on Charts and not on Grid).
  const itemBack = single && pane !== 'list' && !inBar && VIEWS[currentKey]?.showsItem?.() !== false;
  topbar.setBack(itemBack, itemBack ? (listShown || []).find(x => !x.group && x.id === listSel)?.title : '');
  if (inBar && single !== pagedSingle) { pagedSingle = single; queueMicrotask(() => paint(currentKey)); }
  // Borrow from a resizable list before covering the work. The index is fixed,
  // and the user's preferred list width returns when Details closes.
  const roomForList = W - docW - INSP_W - ITEM_MIN;
  const listFloor = !hasList || single ? 0 : index ? INDEX_W : LIST_MIN;
  const overlay = roomForList < listFloor;
  const compress = hasList && !single && !index && !overlay && assistOpen() && listW > roomForList;
  plist.style.setProperty('--docked-list-max', compress ? roomForList + 'px' : '');
  split.classList.toggle('insp-over', overlay);
  split.classList.toggle('insp-sheet', W < 480);
  topbar.setPressed(assistOpen());
}
watchWidth(split, arrange, { now: true });
// The panel button opens and closes the panel on the tab last used; the
// sparkle goes to the chat. Pressing the panel button while the chat showed
// used to switch to Details rather than close, so the button read as off with
// the panel open.
function toggleInspector() {
  const open = !assistOpen();
  inspOnDemand = open && !detailsAvailable(VIEWS[currentKey]);
  if (open) syncDetailsTab();
  inspWanted = open; try { localStorage.setItem('lykos.insp', open ? 'open' : 'closed'); } catch {}
  toggleAssist(open); arrange();
}

// The list's width, dragged like the sidebar's and remembered.
const LIST_W_KEY = 'lykos.listWidth';
const setListW = w => { const px = Math.round(Math.min(Math.max(w, LIST_MIN), innerWidth * 0.46)); document.documentElement.style.setProperty('--list-w', `${px}px`); return px; };
try { const w = +localStorage.getItem(LIST_W_KEY); if (w) setListW(w); } catch {}
plistGrip.addEventListener('pointerdown', e => {
  e.preventDefault(); plistGrip.setPointerCapture(e.pointerId); document.body.classList.add('resizing-list');
  const left = plist.getBoundingClientRect().left;
  let requested;
  const move = ev => { requested = setListW(ev.clientX - left); arrange(); };
  const up = () => { plistGrip.removeEventListener('pointermove', move); plistGrip.removeEventListener('pointerup', up);
    document.body.classList.remove('resizing-list'); if (requested != null) try { localStorage.setItem(LIST_W_KEY, requested); } catch {} };
  plistGrip.addEventListener('pointermove', move); plistGrip.addEventListener('pointerup', up);
});
plistGrip.addEventListener('keydown', e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  const width = plist.getBoundingClientRect().width;
  if (e.key === 'ArrowRight' && plist.style.getPropertyValue('--docked-list-max')) return;
  const requested = setListW(width + (e.key === 'ArrowRight' ? 16 : -16)); arrange();
  try { localStorage.setItem(LIST_W_KEY, requested); } catch {}
});

let studyPeek = null;   // a study opened from a table or figure, shown above the view's own Details
/** The view's own selected item as a key (a record id, or a cell of a table): what a study peek stands over. */
function viewPick(v) {
  let x = null;
  try { x = v?.selected?.() ?? v?.selection?.() ?? null; } catch { return ''; }
  return x == null ? '' : typeof x === 'object' ? String(x.paperId ?? x.id ?? JSON.stringify(x)) : String(x);
}
let rowPeek = null;     // a row's studies; a study opened from it closes back to it
// Closed by Escape or its More's Close study: Details goes back to what the view says about its own selection.
const closeStudyPeek = () => { if (studyPeek) studyPeek = null; else rowPeek = null; if (assistExpanded) { assistTab = 'chat'; drawAssist(); } else drawDetails(); };
assistDetailsFoot.addEventListener('click', e => { if (e.target.closest('[data-peek-close]')) closeStudyPeek(); });
// Let the native disclosure finish its click before late evidence replaces
// the summary under the pointer. Navigation can still replace the whole pane.
let studyPress = null;
assistLog.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0 || !event.target.closest?.('details[data-rs-study] > summary')) return;
  studyPress?.events.abort();
  const events = new AbortController();
  const press = studyPress = { row: rowPeek, view: currentKey, pending: false, events };
  const finish = e => {
    if (e.pointerId != null && e.pointerId !== event.pointerId) return;
    events.abort();
    studyPress = null;
    if (press.pending) requestAnimationFrame(() => {
      if (assistOpen() && assistTab === 'details' && currentKey === press.view && rowPeek === press.row) drawDetails();
    });
  };
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, finish, { capture: true, signal: events.signal });
  window.addEventListener('blur', finish, { signal: events.signal });
});
/** The inspector's Details: what the view says about the selected item. */
function drawDetails() {
  if (studyPress && rowPeek === studyPress.row && currentKey === studyPress.view) { studyPress.pending = true; return; }
  return detailPaging.draw(`${currentKey}|${studyPeek?.id || (rowPeek ? `row:${rowPeek.label}` : '') || VIEWS[currentKey]?.selected?.() || ''}`, drawDetailSections);
}
function drawDetailSections() {
  const v = VIEWS[currentKey];
  let secs = [];
  try { secs = v?.inspect?.(ctx) || []; } catch (err) { console.warn('[inspect]', err); }
  try { secs = [...(reader.inspect?.() || []), ...secs]; } catch (err) { console.warn('[inspect]', err); }
  if (chatPeek) {
    const turns = chatPeek.savedBlock ? [{ blocks: [chatPeek.savedBlock] }]
      : chatPeek.threadId ? (get().threads || []).find(t => t.id === chatPeek.threadId)?.messages || [] : assistant.turns();
    const block = turns[chatPeek.turn]?.blocks?.[chatPeek.block];
    if (!block && !chatPeek.record) chatPeek = null;
    else if (!chatAnswers.ready()) wakeAnswers();
    else secs = [chatAnswers.module().previewSection(chatPeek, block, turns, get(), chatBlockActions(turns))];
  }
  let bare = false;   // nothing selected: the pane says so instead of filling the space with figures nobody asked for
  if(!chatPeek){
    const artifacts=conversationArtifacts(get()).slice(-3).reverse();
    bare=!secs.length;
    if(artifacts.length)secs.push({title:'Research deliverables',html:uiList({id:'research-deliverables',label:'Research deliverables',rows:artifacts.map(a=>uiRow({main:{html:`<button type="button" class="tk-text" data-research-artifact="${esc(a.id)}" data-thread-id="${esc(a.threadId||'')}">${esc(a.artifact.title)}</button>`,detail:[a.artifact.kind],wrap:true}}))}),wire:host=>host.querySelectorAll('[data-research-artifact]').forEach(b=>b.onclick=()=>showResearchRecord(b.dataset.researchArtifact))});
  }
  // A study opened from a table or a link sits over the view's own selection while that selection stays: a record pressed in the page's
  // own list (Library rows, Screening's log) is what Details shows next, not the study opened before it (30 Nov 2026: a rejected record
  // pressed showed the included study opened earlier). The selection is read at the first draw, after the view has settled on it.
  // A row's studies (rowPeek) give way the same way.
  const at = studyPeek || rowPeek ? viewPick(v) : '';
  for (const peek of [studyPeek, rowPeek]) if (peek && !('under' in peek)) peek.under = at;
  if (studyPeek && studyPeek.under !== at) studyPeek = null;
  if (rowPeek && rowPeek.under !== at) rowPeek = null;
  // a part that stands alone (a value's proof pressed on a study's page) is not put under the study's own head
  const alone = secs.some(sec => sec?.alone);
  const focusedPaperId = !chatPeek && !alone && v?.focus?.()?.paperId;
  const detailPaperId = alone ? null : studyPeek?.id || focusedPaperId;
  const peeked = detailPaperId && (get().papers || []).find(x => x.id === detailPaperId);
  // Selected papers and explicit study links share the same header above page-specific details.
  if (peeked && !studyPanel.ready()) studyPanel.ensure().then(() => drawDetails(), err => { subtitle.textContent = err.message; });
  if (peeked && studyPanel.ready()) {
    // a view's parts for another record (the Library's, while a study opened from a table is shown) give way with it
    secs = secs.filter(sec => sec.paperId !== peeked.id && (!sec.recordOf || sec.recordOf === peeked.id));
    // the study draws its own head; one opened from a table (a peek) has Close study in its More, as Escape
    const peek = studyPeek?.id === peeked.id;
    secs.unshift(studyPanel.module().studySection(peeked, ctx, peek ? studyPeek.hasDoc : undefined, { closable: peek }));
    // the record's comments follow its own section (views/comments-pane.mjs)
    if (commentsPane.ready()) secs.splice(1, 0, commentsPane.module().commentsSection({ kind: 'record', id: peeked.id }, { rerender: drawDetails }));
    else commentsPane.ensure().then(() => drawDetails(), () => {});
  } else if (!peeked && !alone) studyPeek = null;
  if (rowPeek?.alive && !rowPeek.alive()) rowPeek = null;
  if (rowPeek && !studyPeek) {
    if (!rowSources.ready()) rowSources.ensure().then(() => drawDetails(), err => { subtitle.textContent = err.message; });
    // the row is what Details is about while it is open: the page's own facts (the table's type, notes, versions) come back with Close row
    else { const sec = rowSources.module().rowSourcesSection(rowPeek, ctx, { redraw: () => drawDetails(), close: () => { rowPeek = null; drawDetails(); } }); secs = [sec]; bare = false; }
  }
  // nothing selected: the open comments that mention this person, each opening where it is
  if (bare && !peeked && (get().comments?.length || get().manuscript?.comments)) {
    if (!commentsPane.ready()) commentsPane.ensure().then(() => drawDetails(), () => {});
    else { const m = commentsPane.module().mentionsSection(t => t.kind === 'record' ? ctx.showStudy(t.id) : go(t.kind === 'manuscript' ? 'manuscript' : 'outputs')); if (m) { secs.push(m); bare = false; } }
  }
  // "Select a record" only while nothing is: a selected item with no details of its own (Analyses' Saved analyses) says so plainly
  const empty = bare && !peeked ? emptyState({ title: (v?.inspect || v?.list) && !viewPick(v) ? 'Select a record' : 'No details', size: 'inline' }) : '';
  if (!secs.length) { assistLog.innerHTML = empty; assistDetailsFoot.replaceChildren(); return; }
  // A redraw after an action in the pane or the view keeps what the reader opened and where they had scrolled.
  const keep = assistLog.querySelector('.insp-sec') ? snapshotScroll(assistLog) : null;
  const focusedAction = assistDetailsFoot.contains(document.activeElement) ? document.activeElement.id : '';
  assistDetailsFoot.replaceChildren();
  assistLog.innerHTML = empty + secs.map((x, i) => `<section class="insp-sec" data-sec="${i}">
    ${x.title ? `<div class="insp-head"><h3>${esc(x.title)}</h3>${x.meta ? `<span class="meta">${esc(x.meta)}</span>` : ''}</div>` : ''}
    <div class="insp-body">${x.html || ''}</div></section>`).join('');
  assistLog.querySelector('#chat-detail-back')?.addEventListener('click',()=>{const id=chatPeek?.threadId;if(id)changeChat(()=>assistant.selectSession(id));chatPeek=null;toggleAssist(true,'chat');});
  assistLog.querySelector('#chat-detail-page')?.addEventListener('click',()=>{chatPeek=null;drawDetails();assistLog.scrollTop=0;});
  secs.forEach((x, i) => { try { x.wire?.(assistLog.querySelector(`[data-sec="${i}"] .insp-body`), ctx, x.paperId ? assistDetailsFoot : undefined); } catch (err) { console.warn('[inspect]', err); } });
  enhancePageUi(assistLog);
  restoreScroll(assistLog, keep);
  if (focusedAction) assistDetailsFoot.querySelector('#' + CSS.escape(focusedAction))?.focus({ preventScroll: true });
}

// ---- sidebar width ---------------------------------------------------------
// The search control and tabs need 224px; cap the other end so the work area
// remains useful. A previously saved narrower width is clamped on load.
const grip = document.getElementById('side-grip');
const SIDE_W_KEY = 'lykos.sideWidth';
const setSideW = w => {
  const px = Math.round(Math.min(Math.max(w, 224), Math.min(360, innerWidth * 0.4)));
  document.documentElement.style.setProperty('--side-w-user', `${px}px`);
  return px;
};
try { const w = +localStorage.getItem(SIDE_W_KEY); if (w) setSideW(w); } catch {}
const keepSideW = () => { try { localStorage.setItem(SIDE_W_KEY, parseInt(getComputedStyle(document.documentElement).getPropertyValue('--side-w-user'))); } catch {} };
grip.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  e.preventDefault(); grip.setPointerCapture(e.pointerId);
  document.body.classList.add('resizing-side');
  const move = ev => setSideW(ev.clientX);
  const up = () => {
    grip.removeEventListener('pointermove', move);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) grip.removeEventListener(type, up);
    document.body.classList.remove('resizing-side'); keepSideW(); reader.reflow?.();
  };
  grip.addEventListener('pointermove', move);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) grip.addEventListener(type, up);
});
grip.addEventListener('dblclick', () => { document.documentElement.style.removeProperty('--side-w-user'); try { localStorage.removeItem(SIDE_W_KEY); } catch {} });
grip.addEventListener('keydown', e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  setSideW(document.querySelector('aside').getBoundingClientRect().width + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 48 : 16));
  keepSideW();
});

/** A folder action whose failure is said in the toolbar rather than lost. */
async function folderAction(fn) {
  try { await fn(); }
  catch (err) { closeDrawer(); subtitle.textContent = `Folder not opened: ${String(err?.message || err).replace(/^Failed to execute '\w+' on '\w+': /, '').slice(0, 120)}`; }
}

// ---- projects and the sidebar's two modes -------------------------------
// The sidebar shows either the review's steps or the project folder. The
// choice is per machine; the rail has room for neither label nor tree, so it
// always shows the steps.
const treeEl = document.getElementById('tree');
const tabs = document.getElementById('side-tabs');
const MODE_KEY = 'lykos.sidemode';
try { sideMode = localStorage.getItem(MODE_KEY) === 'files' ? 'files' : 'review'; } catch {}
function setSideMode(m, { chosen = false } = {}) {
  sideMode = m;
  try { localStorage.setItem(MODE_KEY, m); } catch {}
  // Asking for the files from the rail widens it, when the window has room.
  // Only when asked: at startup a narrow window stays a rail.
  if (chosen && m === 'files' && document.documentElement.dataset.side === 'rail') toggleSide();
  tabs.querySelectorAll('[data-side-mode]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.sideMode === m)));
  nav.hidden = m === 'files';
  // The Workspace/Files switch shows only while the files are open, as the way back (v1 plan: the panel lists the places; ⌘⇧E and the
  // command bar's Show files open the files).
  tabs.hidden = m !== 'files';
  if (m === 'files') {
    treeEl.focus({ preventScroll: true });
    explorerAtLoad = explorer.ensure().then(tree => { if (sideMode === 'files') tree.setVisible(true); }, err => { subtitle.textContent = err.message; });
  } else explorer.module()?.setVisible(false);
  menuSync();
}
tabs.querySelector('[data-side-mode="files"]').insertAdjacentHTML('afterbegin', icon('folder'));
tabs.onclick = e => { const b = e.target.closest('[data-side-mode]'); if (b) setSideMode(b.dataset.sideMode, { chosen: true }); };
tabs.onkeydown = tabArrows('[data-side-mode]');

const projName = document.getElementById('proj-name');
const titleOf = () => projectName(get());
function projectLabel() {
  const c = projects.current();
  if (!projectMode(get())) return titleOf() || c.name || 'New project';   // during setup, the name given in New project
  return titleOf() || (c.kind !== 'local' && c.name) || projects.activeFolder()?.name || 'Untitled review';
}
function projectMenu() {
  const cur = projects.currentId();
  const list = projects.switchList();
  if (!list.some(p => p.id === cur)) list.unshift(projects.current());
  const label = p => p.id === cur ? projectLabel() : (p.name || (p.kind === 'local' ? 'Untitled review' : p.path?.split('/').pop() || 'Project'));
  // ---- project folders: the list, then New/Open/Close, the folder, and Manage projects
  showMenu(document.getElementById('proj'), [
    ...list.slice(0, 12).map(p => ({ label: label(p), checked: p.id === cur,
      meta: ['local', 'app'].includes(p.kind) ? 'App storage' : p.kind === 'path' ? p.path.split('/').slice(-2, -1)[0] || '' : 'Folder',
      run: () => p.id !== cur && folderAction(() => projects.open(p.id)) })),
    '-', ...['tasks', 'notes', 'changes'].filter(k => order().includes(k)).map(k => ({ label: REGISTRY[k].meta.title, icon: REGISTRY[k].meta.icon, run: () => go(k, { fromNavigation: true }) })),   // left the panel's foot (v1 plan)
    { label: sideMode === 'files' ? 'Show review steps' : 'Show files', icon: sideMode === 'files' ? 'navigation' : 'folder', meta: '⌘⇧E', run: toggleFiles },   // the Files tab's place (v1 plan)
    '-', ...projectItems(),
  ].filter(Boolean), { className: 'project-menu', minWidth: 300 });
}
// The project commands of the project menu: All projects and New project in the menu, the rest in two submenus, so the menu is the
// projects, four places and five rows (the owner, 6 Dec 2026, on 17 rows: "isn't it very long"; nothing removed, only moved one level in).
// No folder entries where folders cannot be opened (a hosted tab).
function projectItems() {
  const folders = canOpenFolders(), f = projects.activeFolder();
  const open = [
    folders && { label: 'Open project', icon: 'folder', meta: '⌘O', run: () => folderAction(() => projects.openFolder()) },
    !inDesktop() && { label: 'Open Drive folder…', icon: 'cloud', run: () => folderAction(async () => (await import('./lib/drive-open.mjs')).openFromDrive()) },
    folders && inDesktop() && { label: 'Add projects from folder…', icon: 'folder-plus', run: () => folderAction(async () => { const report = await projects.addProjectCollection(null, { chooser: async (found, folder) => (await import('./views/folder-import-dialog.mjs')).chooseProjects(found, folder, { title: 'Add projects', confirm: 'Add' }) }); if (report) { ctx.rerender(projects.collectionMessage(report)); } }) },
    '-',
    { label: 'Manage projects', icon: 'settings', run: () => { go('settings:projects'); } },
  ].filter(Boolean);
  const self = [
    f && { label: 'Project folder', icon: 'folder', run: () => go('folder') },
    f?.can.reveal && { label: 'Show in Finder', icon: 'folder', run: () => f.reveal('') },
    folders && ['local', 'app'].includes(projects.current().kind) && { label: 'Move to folder', icon: 'upload', run: () => folderAction(() => projects.saveLocalToFolder(get())) },
    !projects.isNone() && { label: 'Export project…', icon: 'export', run: () => menuCommand('backup') },
    // a submitted paper's project is locked against every write; either step needs a reason, kept in the lock's log (work queue row 73)
    f && !f.readOnly && (projectLock()?.locked ? { label: 'Unlock project…', icon: 'unlock', run: () => changeLock(false) } : { label: 'Lock project…', icon: 'lock', run: () => changeLock(true) }),
    '-',
    { label: 'Close project', icon: 'close', run: () => folderAction(() => projects.closeProject()) },
  ].filter(Boolean);
  return [
    { label: 'All projects', icon: 'projects', run: () => go('dashboard') },
    { label: 'New project', icon: 'plus', run: () => folderAction(() => projects.newProject()) },
    { label: 'Import project…', icon: 'import', run: () => menuCommand('restore') },   // beside New project: the way in on another computer
    { label: 'Open', icon: 'open', submenu: open },
    { label: 'This project', icon: 'folder', submenu: self },
  ];
}
function wireProjects() {
  document.getElementById('proj').onclick = e => { e.stopPropagation(); projectMenu(); };
  // The label reads the recent-projects list from localStorage; a store update
  // (every keystroke) only reaches it once a frame, and only when what the
  // label is made of has changed.
  let shownSig = null, syncQueued = false;
  const sync = () => {
    syncQueued = false;
    const title = titleOf();
    const sig = `${title}\u0000${projectMode(get()) || ''}\u0000${projects.activeFolder()?.name || ''}`;
    if (sig === shownSig) return;
    shownSig = sig;
    const label = projectLabel();
    projName.textContent = label;
    document.title = `Lykos: ${label}`;
    syncWindowDoc();
    projects.describe(projects.currentId(), { name: title, type: projectMode(get()) ? researchType(get()).label : '',
      blank: !projectMode(get()) && !(get().papers || []).length && !get().project });
  };
  subscribe(() => { if (!syncQueued) { syncQueued = true; requestAnimationFrame(sync); } }); sync();
  wireStatus(shellState);
  wirePalette(shellState);
  onExplorerLoaded(tree => tree.mount(treeEl, {
    openDocument,
    canCloseFolder: rel => VIEWS.files?.canCloseFolder(rel),   // no Files page loaded: nothing of it is open
    showFile: async (rel, how) => { (await viewOf('files')).show(rel, how); if (currentKey !== 'files') go('files'); },
    openFile: async () => (await viewOf('files')).pickFile(() => { if (currentKey !== 'files') go('files'); }),
    say: msg => { subtitle.textContent = msg || ''; },
    // The repaint clears the topbar message; the action's own report outlives it.
    changed: () => { const said = subtitle.textContent; refreshCounts(); paint(currentKey); subtitle.textContent = said; },
    moved: (from, to) => { viewOf('files').then(f => f.moved(from, to)); },

  }));
  setSideMode(sideMode);
}

// The shell's state and commands that the parts split off from this file (shell/*.mjs, Structure audit step 8) read and set. Each is a
// getter where it changes or is declared further down, so a part reads the current value.
const shellState = {
  topbar, saveMenu: null, planUsageMenu: null, paintWork, subtitle,
  get agentItem() { return agentItem; }, set agentItem(v) { agentItem = v; }, get agentCard() { return agentCard; }, set agentCard(v) { agentCard = v; }, railKeys, navTitle, navIcon, order, VIEWS, ctx, go, viewOf, rememberPage, view, togglePalette, paint, refreshCounts, closeDocument,
  folderAction, TYPING, travelUndo, projectBackup, toggleChatFind, toggleSide, toggleFiles, toggleInspector, toggleChat, toggleShortcuts,
  projectLabel, syncPanelButtons, batchOf, aidOpen, toggleAssist, assistOpen, batchLoad, batchFailed, bottomModelMenu,
  projectItems, openStudy, explorer, projectMemory, openProjectHit, currentContext, aidFailed, assistIn, assistSend, attachStore, runAid,
  openModelSettings, chatModelMenu, toolsAnchor, assistEl, holdPageSelection, setSideMode, closeStudyPeek,
  get startOpen() { return startOpen; }, set startOpen(v) { startOpen = v; },
  get menuSync() { return menuSync; }, set menuSync(v) { menuSync = v; },
  get afterFirstView() { return afterFirstView; },
  get currentKey() { return currentKey; },
  get sideMode() { return sideMode; },
  get openPaper() { return openPaper; },
  get docLarge() { return docLarge; }, enlargeDocument,
  get assistExpanded() { return assistExpanded; },
  get batchMod() { return batchMod; },
  get assistTab() { return assistTab; },
  get repaintStatus() { return repaintStatus; }, set repaintStatus(v) { repaintStatus = v; },
  get heldSelection() { return heldSelection; }, set heldSelection(v) { heldSelection = v; },
  get studyPeek() { return studyPeek || rowPeek; },
  get keyHandler() { return keyHandler; },
};
// ---- status bar (shell/status.mjs) and command palette (shell/palette.mjs) ----

// ---- layout every view shares ----------------------------------------------
// A table column that holds only numbers is set right-aligned in tabular
// figures, header included, as a data table is read. (A panel header is a head
// bar built by uiBar: lib/bar-fit.mjs fits it, so the shell fits nothing.)
function numericColumns(root) {
  const NUM = /^[−-]?[\d.,]+\s*%?$/;
  for (const table of root.querySelectorAll('table')) {
    const rows = [...table.tBodies].flatMap(b => [...b.rows]);
    if (!rows.length) continue;
    const cols = Math.max(...rows.map(r => r.cells.length));
    for (let c = 0; c < cols; c++) {
      const cells = rows.map(r => r.cells[c]).filter(Boolean);
      const filled = cells.filter(td => td.textContent.trim() && td.textContent.trim() !== '—');
      if (filled.length < 2 || !filled.every(td => !td.querySelector('input,select,button,textarea') && NUM.test(td.textContent.trim()))) continue;
      cells.forEach(td => td.classList.add('num'));
      table.tHead?.rows[0]?.cells[c]?.classList.add('num');
    }
  }
}

// ---- keyboard (shell/keys.mjs) ----
wireKeys(shellState);

// ---- the menu bar and the window as a document (desktop): shell/menu-bar.mjs ----
wireMenuBar(shellState);


// A manuscript keystroke updates the store, but the navigation counts do not
// need to scan every screening and extraction record for each keystroke.
let countsT = null;
subscribe(() => {
  const before = navShape;
  drawNav();
  if (before !== navShape && currentKey !== 'settings' && !order().includes(currentKey)) go('overview');
  clearTimeout(countsT); countsT = setTimeout(refreshCounts, 120);
});

// The project is read from storage before the first view is drawn, so a view
// never renders against an empty project and then jump when it arrives.
performance.mark('lykos:modules');
// Work that need not hold up the first view starts once the view is on screen and the page is idle (at most 2 s after it; WebKit has no
// requestIdleCallback, so there lib/idle.mjs waits for a pause in the input; the start screen counts as a first view): the offline cache, the team,
// the hand-offs, the summaries, the history.
let afterFirstView;
const firstViewShown = new Promise(r => { afterFirstView = r; });
firstViewShown.then(wireTips);
const whenIdle = fn => firstViewShown.then(() => new Promise(r => idle(r, { timeout: 2000 }))).then(fn);
// protocol scenarios' numbers, worked out ahead 2 s after the first view (views/protocol-scenarios.mjs warmScenarios)
whenIdle(() => { if (get().protocol?.scenarios?.length) setTimeout(() => import('./views/protocol-scenarios.mjs').then(m => m.warmScenarios(get()), () => {}), 2000); });
whenIdle(() => import('./lib/offline-cache.mjs').then(m => { staleBuild = m.recoverStaleBuild; m.registerOfflineCache(); m.remindExport(() => menuCommand('backup')); }, () => {}));
// Which project, and where it is kept, is settled before anything is read. A
// folder whose project file cannot be read is not opened as an empty project:
// the first edit would be saved over it.
// What this project's last first view loaded beyond the static graph (its page, the Overview's stages, the progress and analysis checks)
// starts loading now, beside the settings and the project read rather than after them; the hint is written once the first view is on screen.
const FIRST_VIEW_HINTS = 'lykos.firstView';
const firstViewHints = () => { try { return JSON.parse(localStorage.getItem(FIRST_VIEW_HINTS) || '{}') || {}; } catch { return {}; } };
const startHint = projects.isNone() ? null : firstViewHints()[projects.currentId()] || null;
// A project that opened on the chat home last time has its window shown with the home's first screen in it (below, once the settings are
// in); any other project other than the unused local one: the normal window, before it loads.
// The owner, 6 Dec 2026: "first screen should not be the assistant anymore". A start opens on its page (Overview for a fresh start); the
// chat's home opens from the Assistant. 'lykos.startOn' = 'assistant' in local storage keeps the earlier start on the chat's home.
const START_ON_CHAT = (() => { try { return localStorage.getItem('lykos.startOn') === 'assistant'; } catch { return false; } })();
const firstScreenKept = START_ON_CHAT && startHint?.chat && arrivesFresh(projects.currentId()) ? firstScreens()[projects.currentId()] : null;
const keptScreen = firstScreenKept?.build === BUILD_ID && BUILD_ID ? firstScreenKept : null;
if (!projects.isNone() && projects.currentId() !== projects.LOCAL && !keptScreen) windowMode('normal');
// (with a kept first screen, once it is drawn: their code is evaluated beside the project's read, not before the screen)
function loadHinted(hint = startHint) {
  const quietly = p => p?.catch?.(() => {});   // a failed load is said where the module is used
  if (START_ON_CHAT && hint?.chat) quietly(chatHomeMod.ensure().then(m => m.preloadHome()));   // the home's own code, drawn as soon as the project is in
  if (hint?.view && LOAD[hint.view]) quietly(LOAD[hint.view]());
  if (hint?.stages) quietly(import('./lib/overview-panel.mjs'));
  if (hint?.checks) quietly(progressChecks.ensure());
  if (hint?.analysis) quietly(analysisChecks.ensure());
}
if (!keptScreen) loadHinted();
// no project open: the start screen's code loads beside the settings rather than after them
if (projects.isNone()) import('./views/start.mjs').catch(() => {});
// App-wide settings (name, model connections and keys, PubMed contact) are read first: the start
// screen shows them with no project open, and a project that opens next adds what it holds to them.
// Where the project is kept is asked at the same time (both wait on the shell): it is used only once the settings are in.
const preparing = projects.prepare();
// These read-only inbox requests can run beside the folder read. Apply their results only after the project is loaded.
const readLibraryInbox = () => Promise.allSettled([libraryRecoveryNative(), libraryAuditNative()]);
const earlyInbox = inDesktop() && !projects.isNone() && projects.currentId() !== projects.LOCAL ? readLibraryInbox() : null;
preparing.catch(() => {});   // its failure is met below, where it is awaited
await loadAppSettings();
performance.mark('lykos:settings');
onAppSettings(notify);
if (keptScreen) {
  if (modelConfigured(assistant.sessionProfile(settings.profiles(), settings.modelFor('chat')))) showFirstScreen(keptScreen);
  windowMode('normal');
  loadHinted();
}
// the desktop app keeps itself current (lib/app-update.mjs); on the site, a Mac visitor is offered it (lib/get-app.mjs): each loaded only there
setTimeout(() => import(window.__TAURI_INTERNALS__ ? './lib/app-update.mjs' : './lib/get-app.mjs').then(m => (m.startUpdates || m.offerDesktopApp)()).catch(() => {}), 1500);
try {
  useBackend(await preparing);
  performance.mark('lykos:prepared');
  // No project open: the start screen, and nothing else starts — no
  // background jobs, no inbox, nothing loaded that a save could write.
  if (projects.isNone()) await showStart();
  // a folder's open leaves the records only protocol scenarios' runs found on disk until something asks (store.need; plan §4.15)
  useOnDemand();
  // the loading splash, for an open over a quarter second
  setTimeout(() => import('./lib/load-splash.mjs').then(m => m.showLoadSplash({ name: projects.current().name, show: () => windowMode('normal') })).catch(() => {}), 250);
  await load();
  performance.mark('lykos:project');
  // A first launch: the local project was never used, so there is nothing to open.
  if (projects.currentId() === projects.LOCAL && !projectMode(get()) && !(get().papers || []).length && !get().project) {
    projects.describe(projects.LOCAL, { blank: true });
    await showStart();
  }
} catch (err) {
  // The project could not be opened: said, then the start screen, which lists
  // it with every other. Nothing is written to it.
  windowMode('normal');
  await confirmAsk(`Could not open ${projects.current().name || 'the project'}`,
    { detail: String(err?.message || err).slice(0, 200), confirm: 'Show projects' });
  await projects.closeProject().catch(() => location.reload());
  await new Promise(() => {});   // the reload replaces this page
}
// A project is open: the window takes its normal shape (the start screen took the welcome one).
windowMode('normal');
// The people of a shared project: the person here joins its team, and comments that name them are said once (lib/team-start.mjs).
whenIdle(() => import('./lib/team-start.mjs')).then(m => m.startTeam({ drive: projects.current().kind === 'drive' && !viewOnly(), get, update: updateStore, notice: showShellNotice,
  showMentions: () => { toggleAssist(true, 'details'); arrange(); } })).catch(() => {});
if (inDesktop()) {
  // Both reads go to the native side at once; they are applied in order, the
  // recovered papers first, so the audit can cover them.
  const [recoveryRead, auditRead] = await (earlyInbox || readLibraryInbox());
  try {
    if (recoveryRead.status === 'rejected') throw recoveryRead.reason;
    const text = recoveryRead.value;
    const recovery = text ? JSON.parse(text) : null;
    if (recovery?.project === projectIdentity().current && recovery.batchId && !(get().appliedRecoveryBatches || []).includes(recovery.batchId)) {
      await withSections('scenarioPapers', () => updateStore(s => {
        { const held = new Set(s.papers.map(x => x.id)); addMainRecords(s, (recovery.papers || []).filter(p => p.id && p.title && !held.has(p.id))); }
        s.appliedRecoveryBatches = [...(s.appliedRecoveryBatches || []), recovery.batchId]; return s;
      }));
    }
  } catch (error) { console.warn('Paper recovery:', error); }
  try {
    if (auditRead.status === 'rejected') throw auditRead.reason;
    const text = auditRead.value;
    const audit = text ? JSON.parse(text) : null;
    if (audit?.project === projectIdentity().current) updateStore(s => applyAvailabilityAudit(s, audit));
  } catch (error) { console.warn('Availability audit:', error); }
}
performance.mark('lykos:loaded');
// (a reload while it loads cancels the import: unhandled, WebKit reported it as a page error, 7 Nov 2026)
setTimeout(() => import('./lib/warm-views.mjs').then(m => m.warmViews({ keys: [...railKeys(), ...FOOTER], lists: [nav, document.getElementById('foot')],
  load: k => LOAD[k] && viewOf(k).catch(() => {}), current: () => currentKey }), () => {}), 600);
wireProjects();
repairRecords();
applyRates(settings.settings());

settings.ensureJevProfile();
// Tasks other projects sent here (lib/task-handoff.mjs), taken on load and on focus.
const takeHandoffs = () => handoffs.ensure().then(m => m.absorbIntoOpenProject({ onChange: () => { refreshCounts(); if (currentKey === 'tasks') paint(currentKey); }, onReview: () => go('protocol:changes'), onHeld: () => { if (currentKey === 'overview') paint(currentKey); } }), err => console.warn('[handoffs]', err.message));
whenIdle(takeHandoffs); window.addEventListener('focus', takeHandoffs);
// A protocol placed in the app's inbox is applied to the review it names, and
// every stored proposal's verdict is derived again from its answers.
// the inbox is taken only once the late abstracts are in (a batch keeps copies of records; a box may screen them); else it stays in the
// inbox. It waits for the read that starts after the first frame, and never starts it earlier.
if (inDesktop()) firstViewShown.then(() => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)))).then(() => whenReady()).then(() => takeInboxNative(), () => null).then(async text => {
  if (!text) return;
  let box; try { box = JSON.parse(text); } catch { return; }
  const { current } = projectIdentity();
  if ((box?.jevCrossCheck || box?.screeningBatch) && box.projectId === current) await screeningImport.ensure();   // a failed load is the catch below
  if (box?.jevCrossCheck && box.projectId === current) {
    const { applyJevCrossCheck } = screeningImport.module();
    try { updateStore(s => applyJevCrossCheck(s, box.jevCrossCheck)); refreshCounts(); paint(currentKey); }
    catch (error) { console.warn('Jev import:', error); }
    return;
  }
  if (box?.screeningBatch && box.projectId === current) {
    const { applyScreeningBatch } = screeningImport.module();
    try { updateStore(s => applyScreeningBatch(s, box.screeningBatch)); } catch (error) { console.warn('Screening import:', error); }
    return;
  }
  if (!(box?.protocol?.criteria || Array.isArray(box?.decisions) || Array.isArray(box?.values)) || (box.projectId && box.projectId !== current)) return;
  const proposeValue = Array.isArray(box.values) ? (await proposals.ensure()).propose : null;
  const { reapply: reapplyRules } = box.protocol?.criteria ? await decisionModel.ensure() : {};
  let changed = 0, n = 0;
  if (box.protocol?.criteria) updateStore(s => {
    const p = s.protocol || { title: '', pico: {}, criteria: [] };
    s.protocol = { ...p, title: box.protocol.title || p.title, pico: { ...(p.pico || {}), ...(box.protocol.pico || {}) }, criteria: box.protocol.criteria };
    const rules = criteriaAt(box.protocol.criteria, 'ta');
    if (box.reset) { s.proposals = { ...(s.proposals || {}), ta: {} }; }
    for (const [id, pr] of Object.entries(s.proposals?.ta || {})) {
      if (!(pr.tier === 'jev' || pr.jev)) continue;
      const src = pr.jev || pr; const next = reapplyRules(src, rules); n++;
      const fresh = { ...src, verdict: next.verdict, p: next.p, eligible: next.eligible ?? src.eligible ?? null, criteria: next.criteria, tier: 'jev', at: new Date().toISOString() };
      delete fresh.jev; if (fresh.verdict !== pr.verdict) changed++;
      s.proposals.ta[id] = fresh;
    }
    s.jobs = [{ id: `j${Date.now().toString(36)}`, kind: 'protocol', label: `Protocol from file: ${box.protocol.criteria.length} criteria, ${changed} of ${n} verdicts changed`, status: 'done', startedAt: new Date().toISOString(), endedAt: new Date().toISOString(), progress: '', done: n, total: n, stop: false, result: box.note || null, error: null }, ...(s.jobs || [])].slice(0, 200);
    return s;
  });
  // Decisions made outside the app come in by title or DOI, attributed to the
  // reviewer the file names; each goes through the same log as a keypress.
  if (Array.isArray(box.decisions)) {
    const st = get(); const byDoi = new Map(st.papers.filter(p => p.doi).map(p => [p.doi.toLowerCase(), p])); const byTitle = new Map(st.papers.map(p => [p.title.trim().toLowerCase(), p]));
    let applied = 0;
    for (const dc of box.decisions) {
      const p = (dc.doi && byDoi.get(String(dc.doi).toLowerCase())) || byTitle.get(String(dc.title || '').trim().toLowerCase());
      if (!p || !['include', 'exclude', 'uncertain'].includes(dc.decision)) continue;
      try { screenDecide(dc.stage === 'ft' ? 'ft' : 'ta', p.id, dc.decision, { reason: dc.reason || (dc.decision === 'exclude' ? 'Excluded at screening' : ''), by: dc.by || 'file', via: 'file' }); applied++; } catch {}
    }
    updateStore(s => { s.jobs = [{ id: `j${Date.now().toString(36)}d`, kind: 'protocol', label: `Decisions from file: ${applied} of ${box.decisions.length}`, status: 'done', startedAt: new Date().toISOString(), endedAt: new Date().toISOString(), progress: '', done: applied, total: box.decisions.length, stop: false, result: null, error: null }, ...(s.jobs || [])].slice(0, 200); return s; });
  }
  // Extracted values come in the evidence contract's shape (plan 5.1): a
  // value, the quote it came from, who extracted it, and how it was verified.
  if (Array.isArray(box.values)) {
    const st = get(); const byDoi = new Map(st.papers.filter(p => p.doi).map(p => [p.doi.toLowerCase(), p])); const byTitle = new Map(st.papers.map(p => [p.title.trim().toLowerCase(), p]));
    // A verified value is written as one (the single value writer, lib/fields.mjs);
    // an unverified one waits as a proposal for review, as an imported table's do.
    let n = 0;
    for (const v of box.values) {
      const p = (v.doi && byDoi.get(String(v.doi).toLowerCase())) || byTitle.get(String(v.title || '').trim().toLowerCase());
      if (!p || !v.field || v.value == null || v.value === '') continue;
      const value = String(v.value), note = v.quote ? `From the ${v.source || 'full text'}: “${v.quote}”` : '';
      if (v.verified) setAnchoredValue(p.id, v.field, { reported_value: value, normalized_value: value, origin: 'manual', extractor: v.by || 'file', evidence: [], rationale: note });
      else proposeValue(p.id, { column_id: v.field, value, normalized_value: value, availability: 'present', evidence: [], rationale: note, origin: 'imported', mode: 'verify', verify: null, model: null, run_id: null });
      n++;
    }
    updateStore(s => {
      s.jobs = [{ id: `j${Date.now().toString(36)}v`, kind: 'protocol', label: `Values from file: ${n}`, status: 'done', startedAt: new Date().toISOString(), endedAt: new Date().toISOString(), progress: '', done: n, total: box.values.length, stop: false, result: null, error: null }, ...(s.jobs || [])].slice(0, 200);
      return s;
    });
  }
  refreshCounts(); paint(currentKey);
  // The file may ask for a fresh pass of the decision model over every
  // outstanding record, as the screening view's Propose would.
  const cfg = settings.modelFor('decide');
  if (box.propose && isJev(cfg) && modelConfigured(cfg)) {
    const st = get(); const rules = criteriaAt(box.protocol.criteria, 'ta');
    const list = st.papers.filter(p => !st.screening?.[p.id] && !st.proposals?.ta?.[p.id]);
    runJob('screen', 'Decision model: Title and abstract', async h => {
      let done = 0; h.count(0, list.length);
      const { screenMany } = await decisionModel.ensure();
      await screenMany(list, rules, cfg, { stage: 'ta', stop: () => h.stopped(), onEach: (r, a) => {
        h.count(++done, list.length);
        if (a && a.verdict) updateStore(s => { s.proposals = s.proposals || {}; s.proposals.ta = s.proposals.ta || {};
          s.proposals.ta[r.id] = { ...a, model: cfg.model, at: new Date().toISOString(), tier: 'jev' }; return s; });
      } });
      return `${done} of ${list.length}`;
    }, { stage: 'ta' }).catch(() => {}).finally(() => { refreshCounts(); paint(currentKey); });
  }
}).catch(err => { if (/^Could not load/.test(err?.message)) subtitle.textContent = err.message; });   // an unreadable file is ignored, as before; a module that could not load is said
subscribe(() => applyRates(settings.settings()));
// A saved project may still name a Codex or Claude Code profile (removed); the first available profile serves instead, and the project says so once.
let retiredT = null;
subscribe(() => {
  clearTimeout(retiredT);
  retiredT = setTimeout(() => {
    if (projects.isNone() || !settings.retiredProfiles().length || (get().notifications || []).some(n => n.id === 'retired-cli-profiles')) return;
    updateStore(st => { addNotice(st, { id: 'retired-cli-profiles', title: 'Codex and Claude Code profiles removed', detail: 'This project named one. The first remaining model profile is used instead; choose another under Settings, Models.', tone: 'info', view: 'settings' }); return st; });
  }, 400);
});
// A registry that asked us to wait is shown as waiting, not as broken.
let registryT = null;
onRegistryStatus((name, msg) => {
  if (msg) { setNote('registry', msg); clearTimeout(registryT); }   // the title bar's work slot names it (plan v1: no status bar)
  else if (noteOf('registry').startsWith(`${name}:`)) { clearTimeout(registryT); registryT = setTimeout(() => setNote('registry', ''), 400); }
});
// Downloads starting and finishing together repaint the library once a frame.
let downloadPaint = false;
onDownloadProgress(() => {
  if (downloadPaint) return;
  downloadPaint = true;
  requestAnimationFrame(() => { downloadPaint = false; if (currentKey === 'library') paint(currentKey); });
});
reconcileJobs();
reconcileRunsIfAny().catch(err => console.warn('[runs]', err.message));
// a Claude batch still out (lib/claude-batch.mjs, loaded only then) is followed again; outside the shell it waits for the desktop app
if (inDesktop() && (get().claudeBatches || []).some(b => b.status === 'pending')) import('./lib/claude-batch.mjs').then(m => m.resumeBatches()).catch(err => console.warn('[batch]', err.message));
liveFirstScreen();
drawNav();
navigationProject = projects.currentId();
const landing = arrivesFresh(navigationProject);   // before restoreNavigation records it
const offeredRoutes = order();
const restoredPage = restoreNavigation(navigationProject, [...offeredRoutes, ...(offeredRoutes.includes('analysis') ? analysisRoutes : []), 'settings', 'files']);
// With a model connected and START_ON_CHAT, a fresh start opens on the chat's home over its page; a refresh keeps the page it was on. The home is drawn as
// soon as the project is in; the page's module and checks load behind it, and the page itself is drawn when the chat gives way to it.
const chatLanding = START_ON_CHAT && landing && projectMode(get()) && modelConfigured(assistant.sessionProfile(settings.profiles(), settings.modelFor('chat')));
if (chatLanding) {
  chatHome = true;
  // what the home reads, worked out a part per task (lib/chat-home.mjs warmHome), then drawn: the kept first screen stays until then
  const home = await chatHomeMod.ensure().catch(() => null);
  await home?.warmHome(() => chatHome && !pageAsked).catch(() => {});
  if (assistExpanded) drawAssist(); else if (chatHome && !pageAsked) openHome();
}
else if (assistExpanded) { chatHome = false; expandChat(false); }   // a first screen kept for a project that no longer opens on the home
if (sendWaiting) { sendWaiting = false; assistSend(); }
// The page the last session ended on loads before the first paint; every other page waits until it is asked for.
// Overview draws its stages independently of proposal handlers. Its badge calls wakeAid and updates when the handlers arrive.
const checksAtLoad = checksNeeded() ? ensureChecks().then(() => null, err => err) : null;
const aidAtLoad = restoredPage.view !== 'overview' && aid.aidNeeded() ? aid.ensureAid().then(() => null, err => err) : null;
await viewOf(restoredPage.view).catch(err => { console.warn('[page]', restoredPage.view, err); restoredPage.view = 'overview'; });
if (aidAtLoad) { const failed = await aidAtLoad; if (failed) aidFailed(failed); }
if (explorerAtLoad) await explorerAtLoad;
if (checksAtLoad) { const failed = await checksAtLoad; if (failed) checksFailed(failed); }
if (!pageAsked) {   // no page was chosen while these loaded
  currentKey = restoredPage.view;
  VIEWS[currentKey]?.restoreNavigation?.(restoredPage);
  if (assistExpanded) { pagePending = true; refreshCounts(); repaintStatus(); rememberPage(); menuSync(); }
  else paint(currentKey);
}
sayChecksFailure();
// The first view is on screen; a driver's earlier requests waited for it (__lykosPanes).
openShell();
afterFirstView();
// The late abstracts are read after this frame; a page that shows them draws again (the Overview only for an evidence baseline).
requestAnimationFrame(() => setTimeout(() => {   // after the frame that shows the first view
  startLateAbstracts();
  if (abstractsLoading()) whenAbstracts().then(() => { if (currentKey !== 'overview' || (get().evidenceBaselines || []).length) paintSoon({ unlessTyping: true }); }, err => console.warn('[abstracts]', err.message));
}, 0));
// what the next start of this project loads beside the project read (FIRST_VIEW_HINTS)
whenIdle(() => {
  try {
    const all = firstViewHints(), s = get();
    all[projects.currentId()] = { view: currentKey, stages: currentKey === 'overview' && projectMode(s) && researchType(s).id !== 'case-report',
      checks: progressChecks.ready(), analysis: analysisChecks.ready(), chat: chatLanding, at: Date.now() };
    for (const id of Object.keys(all).sort((a, b) => (all[b].at || 0) - (all[a].at || 0)).slice(20)) delete all[id];
    localStorage.setItem(FIRST_VIEW_HINTS, JSON.stringify(all));
  } catch { /* storage refused: the next start loads them after the read, as before */ }
});
// Each save keeps the open project's summary for All projects and the start screen (lib/dashboard.mjs loads once the first view is on screen and the page is idle).
whenIdle(() => import('./lib/dashboard.mjs')).then(m => m.keepSummaries(), err => console.warn('[summaries]', `Could not load the project summaries: ${err.message}`));
if (projects.activeFolder()) whenIdle(() => import('./lib/vcs-watch.mjs')).then(m => { m.start(); followFolder(m); }, () => {});   // history records itself, and the folder's changes come in
whenIdle(() => import('./lib/summary-sync.mjs')).then(m => m.startSummarySync(), () => {});   // the summary page kept up to date (§4.15j)
whenIdle(() => {
  // Watch once a project keeps a result.
  const startIfNeeded = () => {
    const s = get();
    if (!s.nma?.result && !['analysis', 'analyses', 'survival', 'dta', 'datasetAnalyses', 'advancedAnalyses', 'propensityAnalyses', 'survivalSensitivity'].some(k => Object.keys(s[k] || {}).length)) return;
    stopWatching();
    Promise.all([import('./lib/auto-rerun.mjs'), import('./lib/snapshot-datasets.mjs')]).then(([m, snap]) => { snap.setFigureLoader(() => import('./views/make-figure.mjs')); m.startAutoRerun(); }, err => console.warn('[auto-rerun]', err));
  };
  const stopWatching = subscribe(startIfNeeded);
  startIfNeeded();
});
// The change syntheses' resampling catches up by itself (lib/resampling-job.mjs, a worker): loaded for a project whose plan has moderators.
whenIdle(() => {
  const startIfNeeded = () => {
    if (!get().synthesis?.change?.moderators?.terms?.length) return;
    stopWatching();
    import('./lib/resampling-job.mjs').then(m => m.startResampling(), err => console.warn('[resampling]', err));
  };
  const stopWatching = subscribe(startIfNeeded);
  startIfNeeded();
});
// One copy of each repeated string in the largest sections (lib/intern-strings.mjs): tens of MB less heap on a large review.
whenIdle(() => import('./lib/intern-strings.mjs').then(m => m.startInterning(), err => console.warn('[intern]', err)));
// The folder's changes come in by themselves (lib/folder-sync.mjs): a status note while a pass takes a moment; the view redrawn after one, not while typing.
function followFolder(w) {
  let noteT = null;
  w.onHistory(e => {
    if (e.syncing === true) { clearTimeout(noteT); noteT = setTimeout(() => setNote('sync', 'Reading the folder'), 400); return; }
    if (e.syncing === false) { clearTimeout(noteT); setNote('sync', ''); }
    if (!e.synced?.applied?.length) return;
    const a = document.activeElement, typing = a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
    refreshCounts();
    if (!typing && currentKey) paintSoon({ unlessTyping: true });
  });
}

// Housekeeping that need not hold up the first view. An interrupted workflow
// run is marked failed (the workflows view follows the store); PDFs a preview
// build saved are retired, and a view showing them is drawn again if any were.
reconcileFlowRunsIfAny().catch(err => console.warn('[workflows]', err));
if (inDesktop()) (async () => {
  const withPdf = () => get().papers.reduce((n, p) => n + (p.pdf ? 1 : 0), 0);
  const before = withPdf();
  await (await import('./lib/preview-migration.mjs')).retireSavedRetrievals();
  if (withPdf() !== before) { refreshCounts(); paintSoon(); }
})().catch(err => console.warn('[preview migration]', err));

// Scheduled searches: whatever fell due while the app was closed runs now,
// and the check repeats every hour it stays open. Results are jobs, so what
// ran unattended is visible afterwards.
const checkDue = async () => {
  try {
    { const ready = whenReady(); if (ready) await ready; }   // new records are matched against the library, abstracts and all
    const [schedule, search] = await Promise.all([scheduled.ensure(), searchRun.ensure()]);
    const ran = [...await schedule.runDue({ settings: settings.settings() }), ...await search.resumePaused({ settings: settings.settings() })];
    if (ran.length) { refreshCounts(); paintSoon(); }
  } catch (err) { console.warn('[schedule]', err); }
};
setTimeout(checkDue, 4000);

// Papers behind attached files are identified as soon as the project opens,
// and whenever a save leaves new ones pending. Progress shows in the sidebar.
onIdentify(msg => {
  setNote('identify', msg || '');   // the title bar's work slot names it (plan v1: no status bar)
  if (!msg) { refreshCounts(); paintSoon(); }
});
const identifyPending = async () => {
  if (!pendingIdentification().length) return;
  try { const ready = whenReady(); if (ready) await ready; } catch { return; }   // a lookup fills a missing abstract: not before the record's own is on
  try { await (await identifier.ensure()).runIdentification(); } catch (err) { console.warn('[identify]', err); }
};
setTimeout(identifyPending, 1500);
let identifyT = null;
subscribe(() => { clearTimeout(identifyT); identifyT = setTimeout(identifyPending, 3000); });
setInterval(checkDue, 3600e3);
// every 15 s only while a workflow schedule is on
let flowsT = null;
const flowClock = () => {
  const on = flowsScheduled(get());
  if (on && !flowsT) flowsT = setInterval(() => runDueFlowsIfAny().catch(err => console.warn('[workflows]', err.message)), 15000);
  else if (!on && flowsT) { clearInterval(flowsT); flowsT = null; }
};
subscribe(flowClock); flowClock();
