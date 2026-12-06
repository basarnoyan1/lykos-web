// Submission: each journal the manuscript went to, what it decided and when, and the next step (scratchpad plan SUBMISSIONS.md;
// the model is lib/submissions.mjs). One page after Reporting: the title bar says where the paper stands, then one row per journal,
// newest first, with the open one's record and its history beneath it (editorRows: one editor at a time).
//
// The page's head is the title bar (page()): Submission, where the paper stands (the current journal's status word), Add submission; More:
// Plan next journal, Response to reviewers….
// A row's own commands are its record's foot: Remove submission, Choose next journal, Read comments, Record update (Status lines and outcomes). Nothing here is
// written without a person's dialog: no web lookups, no status changed by time, no copying of files (a file is a reference into the
// project folder). A decision word is text, never a colour. The chase and the revision become real tasks (syncTasks), so the Tasks page,
// the Overview and All projects show them with no change of their own.
import { views_registry$REGISTRY as REGISTRY } from "../boot.mjs";
import { store$get as get, store$update as update, store$projectGeneration as projectGeneration } from "../boot.mjs";
import { lib_html$esc as esc, lib_html$emptyState as emptyState } from "../boot.mjs";
import { lib_icons$icon as icon } from "../boot.mjs";
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { lib_dialog$formDialog as formDialog } from "../boot.mjs";
import { dateField, wireDateField, dateValue } from '../lib/date-picker.mjs';
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow, lib_ui_actions$uiRowEnd as uiRowEnd } from "../boot.mjs";
import { lib_ui_components$editorRows as editorRows, lib_ui_components$wireEditorRows as wireEditorRows, lib_ui_components$formField as formField } from "../boot.mjs";
import { manuscriptChoices } from '../lib/submission-files.mjs';
import { journalButton, wireJournalButton, chooseJournal } from '../lib/journal-picker.mjs';
import { lib_workflow$targetJournal as targetJournal, lib_workflow$otherJournals as otherJournals } from "../boot.mjs";
import { journalSnapshot, targetChangeNotice, setJournals, journalContext } from '../lib/journal-context.mjs';
import { submissionFiles } from '../lib/submission-package.mjs';
import { lib_text$baseName as baseName } from "../boot.mjs";
import { partState, appSigner } from '../lib/package-state.mjs';
import { lib_journal_profile_state$normalizeJournalProfile as normalizeJournalProfile } from "../boot.mjs";
import { activeProfile } from '../lib/journal-profiles.mjs';
import { countsAgainstProfile } from '../lib/submission-checks.mjs';
import { lib_dates$day as day, lib_dates$plural as plural } from "../boot.mjs";
import { lib_projects$activeFolder as activeFolder } from "../boot.mjs";
import { stageOfFolder, ARCHIVE } from '../lib/folder-map.mjs';
import { openResponses } from './manuscript-submission.mjs';
import { lib_submissions$KINDS as KINDS, lib_submissions$ENDED as ENDED, lib_submissions$normaliseSubmissions as normaliseSubmissions, lib_submissions$ordered as ordered, lib_submissions$current as current, lib_submissions$statusOf as statusOf, lib_submissions$wordOf as wordOf, lib_submissions$summaryLine as summaryLine, lib_submissions$elapsedDays as elapsedDays, lib_submissions$lastSent as lastSent, lib_submissions$openRevision as openRevision, lib_submissions$syncTasks as syncTasks, lib_submissions$isClosed as isClosed, lib_submissions$addAttempt as addAttempt, lib_submissions$addEvent as addEvent, lib_submissions$patchAttempt as patchAttempt, lib_submissions$patchEvent as patchEvent, lib_submissions$removeEvent as removeEvent, lib_submissions$removeAttempt as removeAttempt, lib_submissions$proposalFor as proposalFor, lib_submissions$applyProposal as applyProposal } from "../boot.mjs";




import { lib_note_templates$normaliseNotes as normaliseNotes } from "../boot.mjs";
import { watchNarrowNow } from '../lib/narrow.mjs';
import { STAGES, phraseGroups, stageOfPhrase, progressOf } from '../lib/submission-phrases.mjs';
import { undoPoint, offerUndo } from '../lib/undo-removal.mjs';
import { manuscriptPlacesNow } from './outputs-paper.mjs';

export const meta = { title: 'Submission', icon: 'send' };
export const count = (...a) => REGISTRY.submissions.count(...a);

const today = () => dateValue(new Date());
const WORD = Object.fromEntries(KINDS);
let open = null;         // the attempt whose record is open
let listPage;            // the list's page while nothing is open
let pending = '';        // a part asked for by another page ('read': the decision letter not yet read)
let shown = null;        // { el, ctx } of the last render, for the title bar's actions

/** Another page asks for a part of this one: 'read' opens the letter not yet read into comments. */
export function showPart(part) {
  pending = String(part || '');
  if (pending === 'read') mode = 'journals';
}

/** What the assistant is told about this page: where the paper stands and the journals so far. */
export function assistContext() {
  const s = get(), list = ordered(s.submissions);
  return [`Submission: ${summaryLine(list, today()) || 'not submitted'}`,
    ...list.slice(0, 6).map(a => `${a.journal.label || 'Untitled journal'}: ${statusOf(a).word || 'no events'}${statusOf(a).at ? ` (${statusOf(a).at})` : ''}`)].join('\n');
}

// ---- writing ----------------------------------------------------------------------------------------------------------------------
/** Every change of the list goes through here: the tasks it keeps follow in the same write (lib/submissions.mjs syncTasks). */
function commit(fn) {
  const gen = projectGeneration();
  update(s => {
    if (gen !== projectGeneration()) return s;
    const next = fn(normaliseSubmissions(s.submissions), s);
    const synced = syncTasks(next, s.todos);
    s.submissions = synced.submissions; s.todos = synced.todos;
    return s;
  });
}
const attemptOf = id => normaliseSubmissions(get().submissions).find(a => a.id === id) || null;

// ---- the project folder's files a submission can point at ---------------------------------------------------------------------
let files = { gen: -1, folder: false, loading: null, manuscripts: [], letters: [] };
const KEEP = /\.(docx|pdf|txt)$/i;
/** Reads the folder's top level, its Manuscript folder and their Archive folders once per project; a later call waits for the same read. */
function loadFiles() {
  const gen = projectGeneration(), f = activeFolder();
  if (files.gen === gen && (files.loading || !f || files.folder)) return files.loading || Promise.resolve(files);
  files = { gen, folder: !!f, loading: null, manuscripts: [], letters: [] };
  if (!f) return Promise.resolve(files);
  const read = async () => {
    const entries = [], archived = [];
    const take = (list, into) => { for (const e of list) if (!e.dir && KEEP.test(e.name) && !e.name.startsWith('.') && !e.name.startsWith('~$')) into.push(e); };
    const top = await f.list('').catch(() => []);
    take(top, entries);
    for (const d of top.filter(e => e.dir)) {
      if (stageOfFolder(d.name) === 'archive') take(await f.list(d.rel).catch(() => []), archived);
      else if (stageOfFolder(d.name) === 'manuscript') {
        const inner = await f.list(d.rel).catch(() => []);
        take(inner, entries);
        for (const a of inner.filter(e => e.dir && (stageOfFolder(e.name) === 'archive' || e.name === ARCHIVE))) take(await f.list(a.rel).catch(() => []), archived);
      }
    }
    if (gen !== projectGeneration()) return files;
    files = { gen, folder: true, loading: null, manuscripts: manuscriptChoices(entries, archived), letters: manuscriptChoices(entries, archived, { exts: ['docx', 'pdf', 'txt'] }) };
    return files;
  };
  files.loading = read();
  return files.loading;
}

/** A select of the folder's files: None first; a chosen file no longer there keeps its name, marked. */
function fileSelect(id, choices, chosen, attrs = '') {
  const known = chosen && choices.some(c => c.rel === chosen.rel);
  const opts = [['', files.folder ? 'None' : 'No project folder'], ...(chosen && !known ? [[chosen.rel, files.folder ? `${chosen.name} (not in the folder)` : chosen.name]] : []),
    ...choices.map(c => [c.rel, c.archived ? `${c.name} (Archive)` : c.name])];
  return `<select id="${esc(id)}"${attrs}${files.folder ? '' : ' disabled'}>${opts.map(([v, t]) => `<option value="${esc(v)}"${(chosen?.rel || '') === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
}
const refOf = (rel, choices, before) => {
  if (!rel) return null;
  const c = choices.find(x => x.rel === rel);
  return c ? { rel: c.rel, name: c.name } : before?.rel === rel ? before : { rel, name: rel.slice(rel.lastIndexOf('/') + 1) };
};

// ---- the page ---------------------------------------------------------------------------------------------------------------------
const label = a => a.journal.label || 'Untitled journal';
/** The row's one detail line: the manuscript id, the file sent, the chase day. */
const lineOf = (a, now) => [a.manuscriptId, a.file?.name, a.chaseOn && !ENDED.has(statusOf(a).kind) ? `chase ${day(a.chaseOn, now)}` : ''].filter(Boolean).join(', ');
const sentEvent = a => a.events.find(e => e.kind === 'submitted') || null;
const letterToRead = a => [...a.events].reverse().find(e => (e.kind === 'revise' || e.kind === 'rejected' || e.kind === 'accepted') && e.letter?.trim() && !e.roundId) || null;

function historyRow(a, e, now) {
  const detail = [e.note, e.due && e.kind === 'revise' ? `Response due ${day(e.due, now)}` : '', e.doi, e.letter?.trim() ? 'Letter' : '', e.file?.name].filter(Boolean).map(esc);
  return uiRow({ attrs: { 'data-sb-event': e.id },
    main: { html: `<span class="sb-kind">${esc(wordOf(e))}</span>`, detail },
    cells: [{ col: 'when', kind: 'text', ch: 12, html: esc(day(e.at, now) || 'No date') }],
    end: uiRowEnd({ more: { label: `More for ${wordOf(e)}${e.at ? `, ${day(e.at, now)}` : ''}`, attrs: { 'data-sb-ev-more': e.id } } }) });
}

/**
 * The steps of the journal's process as five labelled segments (owner, 31 Oct 2026, a fulfilment tracker as the pattern): each step its
 * glyph and word over a bar. Passed steps green with a check; the step the paper is at blue with a ring and its bar half drawn; the rest a
 * rule. The last step takes the decision's word and its conventional colour (accepted green, revise amber, rejected red).
 */
// a status: its glyph in the conventional colour, its word in ink (owner, 31 Oct 2026: "icons and texts are preferred over texts with colors").
// In the journal's hands blue, a decision to act on amber, accepted green, rejected red, withdrawn and planned grey.
const STATUS_TONE = { submitted: 'low', status: 'low', revised: 'low', revise: 'warn', accepted: 'good', published: 'good', rejected: 'bad', withdrawn: 'quiet', planned: 'quiet' };
const STATUS_ICON = { submitted: 'send', status: 'send', revised: 'send', revise: 'rename', accepted: 'check', published: 'check', rejected: 'close', withdrawn: 'minus', planned: 'clock' };
const statusHtml = (st, cls = '') => `<span class="sb-status${cls ? ` ${cls}` : ''}" data-tone="${STATUS_TONE[st.kind] || ''}">${STATUS_ICON[st.kind] ? icon(STATUS_ICON[st.kind], { size: 12 }) : ''}<span>${esc(st.word)}</span></span>`;
const OUTCOME_TONE = { accepted: 'good', published: 'good', revise: 'warn', rejected: 'bad', withdrawn: 'quiet' };
function progressHtml(a) {
  const p = progressOf(a);
  if (p.at < 0) return '';
  const last = [...(a.events || [])].reverse().find(e => OUTCOME_TONE[e.kind]), tone = p.outcome && last ? OUTCOME_TONE[last.kind] : '';
  const words = STAGES.map(([, w], i) => (i === STAGES.length - 1 && p.outcome ? p.outcome : w));
  const marks = words.map((w, i) => {
    const state = tone && i === STAGES.length - 1 ? 'end' : i < p.at || (tone && i <= p.at) ? 'done' : i === p.at ? 'now' : 'todo';
    const glyph = state === 'done' ? icon('check', { size: 12 }) : state === 'end' ? icon(tone === 'bad' ? 'close' : tone === 'warn' ? 'rename' : tone === 'quiet' ? 'minus' : 'check', { size: 12 }) : '';
    return `<li class="sb-step" data-state="${state}"${state === 'end' ? ` data-tone="${tone}"` : ''} title="${esc(w)}"${state === 'now' ? ' aria-current="step"' : ''}>`
      + `<span class="sb-step-name"><span class="sb-node" aria-hidden="true">${glyph}</span><span class="sb-step-word">${esc(w)}</span></span><span class="sb-step-fill" aria-hidden="true"></span></li>`;
  }).join('');
  return `<div class="sb-progress"><ol class="sb-steps" aria-label="Steps${p.round > 1 ? `, round ${p.round}` : ''}">${marks}</ol></div>`;
}
/** The wide timeline gives each stage an equal column. Size all columns for the longest actual label, including the final decision. */
function fitProgress(progress) {
  const view = progress.ownerDocument?.defaultView;
  if (!view?.getComputedStyle) return;
  const steps = progress.querySelector('.sb-steps');
  const names = [...steps.querySelectorAll('.sb-step-name')];
  if (!names.length) return;
  const gap = parseFloat(view.getComputedStyle(steps).columnGap) || 0;
  const within = parseFloat(view.getComputedStyle(names[0]).columnGap) || 0;
  const column = Math.max(...names.map(name => name.querySelector('.sb-node').offsetWidth + within + name.querySelector('.sb-step-word').scrollWidth));
  watchNarrowNow(progress, Math.ceil(names.length * column + (names.length - 1) * gap));
}

/** The submission the paper is in now, above the list: its journal, where it stands and since when, and the steps. */
function currentHtml(a, now) {
  if (!a || ENDED.has(statusOf(a).kind)) return '';
  const st = statusOf(a), n = elapsedDays(a, now), p = progressOf(a), due = openRevision(a)?.due;
  const facts = [a.manuscriptId, a.system].filter(Boolean).join(', ');
  // the status's own day, then the day the paper went to the journal and how long ago, each with its date (6 Dec 2026: "3 Dec, 55 days since
  // submission" read as 55 days since 3 Dec; the 55 count from 12 Oct)
  const sent = lastSent(a);
  const since = [st.at ? day(st.at, now) : '', n == null ? '' : `${sent.kind === 'submitted' ? 'submitted' : 'sent back'} ${day(sent.at, now)}, ${plural(n, 'day')} ago`, due ? `response due ${day(due, now)}` : '', p.round > 1 ? `round ${p.round}` : ''].filter(Boolean).join(', ');
  return `<section class="sb-current" aria-label="Current submission">
      <div class="sb-current-top">
        <div class="sb-current-lead"><span class="sb-current-journal">${esc(label(a))}</span>${facts ? `<span class="meta">${esc(facts)}</span>` : ''}</div>
        <div class="sb-current-status">${statusHtml(st, 'sb-current-word')}${since ? `<span class="meta">${esc(since)}</span>` : ''}</div>
      </div>
      ${progressHtml(a)}
    </section>`;
}

function editor(a, now) {
  const sent = sentEvent(a), st = statusOf(a), n = elapsedDays(a, now);
  const field = (lbl, f, value, extra = '') => formField(lbl, `<input id="sb-f-${f}" data-f="${f}" value="${esc(value)}" spellcheck="false" autocomplete="off"${extra}>`);
  return `<div class="sb-record" data-sb-record="${esc(a.id)}">
    ${isClosed(a) || ENDED.has(statusOf(a).kind) ? progressHtml(a) : ''}
    <div class="an-settings sb-fields" data-fit="4">
      ${formField('Journal', journalButton('sb-journal', label(a), 'Journal'))}
      ${field('Manuscript ID', 'manuscriptId', a.manuscriptId)}
      ${formField('Submitted on', dateField('sb-sent', sent?.at || '', 'Submitted on', 'Not sent'))}
      ${field('System', 'system', a.system, ' placeholder="Editorial Manager, ScholarOne…"')}
      ${formField('Manuscript sent', fileSelect('sb-file', files.manuscripts, a.file, ' data-file="file"'))}
      ${formField('Cover letter', fileSelect('sb-cover', files.manuscripts, a.coverLetter, ' data-file="coverLetter"'))}
      ${formField('Chase on', dateField('sb-chase', a.chaseOn, 'Chase on', 'No date'))}
      ${field('Notes', 'notes', a.notes)}
    </div>
    <section class="sb-history" aria-label="History">
      ${uiBar({ kind: 'head', label: 'History', id: 'sb-history-head', lead: { title: 'History', level: 'h3' }, message: { id: 'sb-elapsed', text: n == null ? '' : `${st.word} for ${plural(n, 'day')}` } })}
      ${uiList({ id: 'sb-history', label: `History of the submission to ${label(a)}`, cols: ['when'], rows: a.events.map(e => historyRow(a, e, now)), empty: '<p class="meta">No events</p>' })}
    </section>
    ${uiBar({ kind: 'foot', label: `Submission to ${label(a)}`, id: 'sb-foot', budget: { n: 4, reason: 'the destructive start and three stage actions' },
      start: [{ id: 'sb-remove', label: 'Remove submission', role: 'destructive' }],
      actions: [{ id: 'sb-next', label: 'Choose next journal', role: 'quiet', disabled: !ENDED.has(st.kind) },
        { id: 'sb-read', label: 'Read comments', role: 'secondary', disabled: !letterToRead(a) },
        { id: 'sb-outcome', label: 'Record update', icon: 'plus', role: 'primary', menu: true }] })}
  </div>`;
}

/** The title bar of the page: where the paper stands is the current journal's status word; the journal, its day and the rest are its row's. */
export function pageSpec({ status = '' } = {}, { add = () => {}, plan = () => {}, responses = () => {}, email = () => {}, target = () => {} } = {}) {
  return { title: 'Submission', ...(status ? { status: { text: status, ch: 24 } } : {}),
    actions: [{ id: 'sb-add', label: 'Add submission', icon: 'plus', run: add }],
    overflow: [{ id: 'sb-email', label: 'Read journal email…', run: email }, { id: 'sb-plan', label: 'Plan next journal', run: plan }, { id: 'sb-target', label: 'Change target journal…', run: target }, { id: 'sb-responses', label: 'Response to reviewers…', run: responses }] };
}
/** Where the paper stands, short enough for the bar (24 characters): the status word, the revision's due day or the days waited. */
function standing(list, now) {
  const a = current(list), st = a ? statusOf(a) : null;
  if (!st?.kind) return '';
  const due = st.kind === 'revise' ? openRevision(a)?.due : '', n = ENDED.has(st.kind) || st.kind === 'revise' || st.kind === 'accepted' || st.kind === 'planned' || st.kind === 'published' ? null : elapsedDays(a, now);
  return due ? `Revision due ${day(due, now)}` : n == null ? st.word : `${st.word}, ${n} d`;
}
// The file register and the presentation editor load when their tab is opened.
let mode = 'overview', filesView = null, presentationView = null;
const SHOW = [['overview', 'Overview'], ['journals', 'Journals'], ['files', 'Files'], ['presentation', 'Presentation']];
export function showMode(m) { if (SHOW.some(([k]) => k === m)) mode = m; }
const hasKeyResults = s => !!(s.survival || s.analysis || Object.keys(s.analyses || {}).length);
export function page() {
  const spec = pageSpec({ status: standing(get().submissions, today()) }, { add: () => addSubmission(), plan: () => planNext(), responses: () => openResponses({}, k => shown?.ctx.go(k)), email: () => readEmail(), target: () => changeJournal() });
  // One title bar for the four views (Overview, Journals, Files, Presentation): the status, Make submission files and Add submission stay
  // where they are whichever is shown; a view's own commands go on the switch's row beside it (`view.actions`) and its extra commands at
  // the end of More (6 Dec 2026: Files dropped Make submission files and showed the status Overview hid).
  const head = { ...spec, actions: [{ id: 'sb-make', label: 'Make submission files', icon: 'export', role: 'primary', run: () => makeFiles() }, ...spec.actions] };
  const view = (actions = [], more = []) => ({ ...head, overflow: more.length ? [...head.overflow, '-', ...more] : head.overflow,
    view: { id: 'sb-show', label: 'Show', attr: 'data-sb-show', value: mode, items: SHOW, run: key => { mode = key; shown?.ctx.rerender(); }, actions } });
  if (mode === 'presentation') {
    const disabled = !presentationView?.canPresent();
    return view([{ id: 'sb-present', label: 'Present', icon: 'run', role: 'secondary', disabled, run: () => presentationView?.present() },
      // the key results slide (docs/Key_Results.md), made from the analyses when opened; shown when the project holds one it reads
      ...(hasKeyResults(get()) ? [{ id: 'sb-key-results', label: 'Key results', icon: 'confidence', run: () => import('./key-results-dialog.mjs').then(m => m.openKeyResults(shown?.ctx)) }] : [])],
    disabled || !globalThis.document?.fullscreenEnabled ? [] : [{ id: 'sb-present-full', label: 'Present in full screen', run: () => presentationView.present({ fullScreen: true }) }]);
  }
  if (mode !== 'files') return view();
  const parts = filesView ? filesView.pageParts() : { actions: [], overflow: [] };
  // a file's page (or a quality dimension's) is its own: Back, its title, its commands; no switch
  if (parts.back) return { title: parts.title, back: parts.back, actions: parts.actions, overflow: parts.overflow };
  return view(parts.actions, parts.overflow);
}

export function render(el, ctx) {
  shown = { el, ctx };
  if (mode === 'presentation') return renderPresentation(el, ctx);
  if (mode === 'files') return renderFiles(el, ctx);
  if (mode === 'overview') return renderOverview(el, ctx);
  const s = get(), now = today();
  // a chase task ticked on the Tasks page clears its day here (lib/submissions.mjs syncTasks); written only when something changed
  const synced = syncTasks(s.submissions, s.todos);
  if (JSON.stringify(synced.submissions) !== JSON.stringify(normaliseSubmissions(s.submissions)) || synced.todos.length !== (s.todos || []).length) commit(list => list);
  const list = ordered(get().submissions);
  if (open && !list.some(a => a.id === open)) open = null;
  if (pending === 'read') { const a = list.find(x => letterToRead(x)); if (a) open = a.id; }
  const target = targetJournal(s);
  const rows = editorRows({ id: 'sb-list', label: 'Submissions', items: list, key: a => a.id, title: label, noun: 'submissions', selected: open, page: open ? undefined : listPage,
    columns: [
      { head: 'Journal', cell: a => `<span class="sb-journal">${esc(label(a))}</span><span class="meta sb-line" id="sb-line-${esc(a.id)}">${esc(lineOf(a, now))}</span>` },
      // the status over its date, as the journal over its line: two columns, so a phone shows both without scrolling the table sideways
      { head: 'Status', cell: a => `${statusHtml(statusOf(a))}<span class="sb-when">${esc(day(statusOf(a).at, now))}</span>` }],
    editor: a => editor(a, now) });
  el.innerHTML = list.length ? `<section class="sb-page" aria-label="Submission">
      ${currentHtml(current(list), now)}
      ${rows}
    </section>` : `<section class="sb-page sb-empty" aria-label="Submission">
      ${target ? emptyState({ icon: 'send', title: 'Not submitted yet', detail: `Target journal: ${target}`, actions: [{ id: 'sb-mark', label: 'Mark submitted', primary: true }, { id: 'sb-journal', label: 'Change journal' }] })
        : emptyState({ icon: 'send', title: 'No submission yet' })}
    </section>`;
  el.querySelectorAll('.sb-progress').forEach(fitProgress);
  el.querySelector('#sb-mark')?.addEventListener('click', () => addSubmission());
  el.querySelector('#sb-journal')?.addEventListener('click', () => changeJournal());
  wireEditorRows(el, 'sb-list', { onSelect: k => { open = k; render(el, ctx); }, onPage: n => { listPage = n; open = null; render(el, ctx); } });
  const a = open ? attemptOf(open) : null;
  if (a) wireRecord(el, ctx, a);
  if (files.gen !== projectGeneration() || files.loading) loadFiles().then(() => { if (shown?.el === el && el.isConnected && a) render(el, ctx); });
  if (pending === 'read') { pending = ''; if (a && letterToRead(a)) readComments(a); }
}

function renderPresentation(el, ctx) {
  if (presentationView) return presentationView.renderPresentationSettings(el, ctx);
  el.innerHTML = '<p class="page-loading" role="status">Loading presentation…</p>';
  const loading = el.querySelector('.page-loading');
  return import('./submission-presentation.mjs').then(mod => {
    presentationView = mod;
    if (loading.parentNode !== el || !shown || mode !== 'presentation') return;
    mod.renderPresentationSettings(el, ctx);
    ctx.chrome?.();
  }, err => { loading.textContent = `Could not load the presentation. ${err.message}`; });
}

export function unmount() {
  shown = null;
  presentationView?.closePresentation();
}

/** Files: the folder's documents and the current submission are this page's; the list is views/submission-files.mjs. */
// Overview (plan v1 step 6, the Submission mock): the journal, round and due day of the submission under way; the files it sends, what each is
// made from and its state; the journal's requirements beside them; one Make submission files. Everything is read from the record: the
// submissions (lib/submissions.mjs), the package (lib/submission-package.mjs) and the journal profile (lib/submission-checks.mjs).
const FILE_STATE = { unpackaged: 'Not packaged', built: 'Built', stale: 'Changed since built', folder: 'In the folder', cannot: 'Cannot build', missing: 'Missing', unknown: 'Not built', other: 'Not this review' };
function madeFrom(r, pkg) {
  if (r.id === 'main-text') return 'Manuscript';
  if (r.manuscript) return 'Tables and figures';   // in the manuscript, not in the package (lib/manuscript-places.mjs)
  const src = r.itemId ? pkg.items?.[r.itemId]?.source : null;
  if (src?.generated) return 'Made from the record';
  if (src?.view) return src.label || 'Saved output';
  if (src?.path) return baseName(src.path);
  return r.file ? 'Project folder' : 'Not made';
}
function overviewHtml(s, now) {
  const a = current(ordered(s.submissions)), jc = journalContext(s);
  const due = a ? openRevision(a)?.due : null, round = a ? progressOf(a).round : null;
  const kv = (k, v) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`;
  const facts = `<dl class="sb-kv">${kv('Journal', a ? label(a) : jc.journal || 'No target journal')}${kv('Status', a ? statusOf(a).word : 'Not submitted')}${kv('Round', round ? String(round) : 'None')}${kv('Due', due ? day(due, now) : 'No date')}</dl>`;
  const pkg = s.package || { parts: [], items: {} }, sigOf = pkg.parts?.length ? appSigner(s) : null;
  // the manuscript's tables and figures as Files lists them (lib/manuscript-places.mjs), for its file list and the journal limits below
  const placed = manuscriptPlacesNow(s);
  const groups = submissionFiles(s, { partState: part => partState(pkg, part, { state: s, sigOf }), files: files.manuscripts, attempt: a, profile: jc.profile, placed });
  const rows = groups.flatMap(g => g.rows).map(r => uiRow({ table: true, attrs: { 'data-sb-file': r.id }, main: { html: `<span class="sb-file" title="${esc([r.file, r.format].filter(Boolean).join(', '))}">${esc(r.name)}</span>` },
    cells: [{ col: 'made', kind: 'text', ch: 20, html: esc(madeFrom(r, pkg)) }, { col: 'state', kind: 'text', ch: 18, html: `<span class="sf-state" data-state="${esc(r.state)}">${esc(FILE_STATE[r.state] || r.state)}</span>` }] }));
  const head = uiRow({ table: true, cls: 'sb-ov-head', attrs: { role: 'presentation', 'aria-hidden': 'true' }, main: { html: '<span>File</span>' },
    cells: [{ col: 'made', kind: 'text', ch: 20, html: '<span>Made from</span>' }, { col: 'state', kind: 'text', ch: 18, html: '<span>State</span>' }] });
  const filesList = uiList({ id: 'sb-ov-files', label: 'Submission files', cols: ['made', 'state'], text: 'short', rows: [head, ...rows] });
  const profile = activeProfile(normalizeJournalProfile(s.journalProfile));
  const limitOf = r => r.limit == null ? '' : typeof r.limit === 'object' ? (r.limit.max != null ? `${r.limit.max.toLocaleString('en-US')} max` : `${Number(r.limit.min).toLocaleString('en-US')} min`) : Number(r.limit).toLocaleString('en-US');
  const reqs = (s.manuscript?.blocks || []).length ? countsAgainstProfile(s.manuscript.blocks, profile || {}, { assets: s.manuscript?.assets || [], notes: s.manuscript?.notes || {}, section: s.manuscript?.section || null, placed }) : [];
  const reqRows = [uiRow({ table: true, main: { html: '<span>Reference style</span>' }, cells: [{ col: 'value', kind: 'text', ch: 16, html: esc(jc.referenceStyle ? jc.referenceStyle[0].toUpperCase() + jc.referenceStyle.slice(1) : 'Not set') }] }),
    ...reqs.map(r => uiRow({ table: true, attrs: r.over || r.under ? { 'data-over': 'true' } : {}, main: { html: `<span>${esc(r.label || r.what)}</span>` },
      cells: [{ col: 'value', kind: 'text', ch: 16, html: esc(`${r.value != null ? Number(r.value).toLocaleString('en-US') : '—'}${limitOf(r) ? ` of ${limitOf(r)}` : ''}`) }] }))];
  const reqList = uiList({ id: 'sb-ov-reqs', label: 'Journal requirements', cols: ['value'], text: 'short', rows: reqRows });
  return `<section class="sb-page sb-ov" aria-label="Submission overview">
      ${facts}
      <div class="sb-ov-grid">
        <section class="sb-ov-part" aria-labelledby="sb-ov-files-h"><h2 class="sb-ov-title" id="sb-ov-files-h">Files</h2>${filesList}</section>
        <section class="sb-ov-part" aria-labelledby="sb-ov-reqs-h"><h2 class="sb-ov-title" id="sb-ov-reqs-h">Journal requirements</h2>${profile ? '' : '<p class="meta sb-ov-note">No limits: no journal profile</p>'}${reqList}</section>
      </div>
    </section>`;
}
function renderOverview(el, ctx) {
  el.innerHTML = overviewHtml(get(), today());
  watchNarrowNow(el.querySelector('.sb-ov-grid'), 760);
  if (files.gen !== projectGeneration() || files.loading) loadFiles().then(() => { if (shown?.el === el && el.isConnected && mode === 'overview') renderOverview(el, ctx); });
}
/** Make submission files: the package's parts that changed or were never built are built (views/package-view.mjs, act build-changed). */
async function makeFiles() {
  if (!(get().package?.parts || []).length) { shown?.ctx.say?.('No tables or figures in the package yet. Add them in Tables and figures.'); return; }
  const o = await import('./outputs.mjs'); o.selectShow('package'); shown?.ctx.go('outputs');
  const pv = await import('./package-view.mjs');
  requestAnimationFrame(() => pv.act('build-changed'));
}

function renderFiles(el, ctx) {
  if (!filesView && !el.querySelector('.sf-page, .sf-detail')) el.innerHTML = '<section class="sb-page sf-page" aria-label="Submission files" aria-busy="true"></section>';
  const go = async () => {
    const first = !filesView;
    filesView ||= await import('./submission-files.mjs');
    if (shown?.el !== el || mode !== 'files') return;
    await filesView.render(el, ctx, { files: files.manuscripts, attempt: current(ordered(get().submissions)) });
    if (first && shown?.el === el && mode === 'files') ctx.rerender();   // the title bar takes Files' commands once they are here
  };
  go().catch(err => console.warn('[submission]', err?.message || err));
  if (files.gen !== projectGeneration() || files.loading) loadFiles().then(() => { if (shown?.el === el && el.isConnected && mode === 'files') go(); });
}

/** Repaints the page and its title bar (whose status follows the list) as it was asked last, keeping focus on the control with the same id. */
function redraw() {
  if (!shown?.el?.isConnected) return;
  const id = document.activeElement?.id;
  shown.ctx.rerender();
  if (id) document.querySelector(`#view [id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
}
/** After a field's edit only the row's line changes (a field never changes the status word): the form is not drawn again, so focus stays. */
function readouts(el, id) {
  const a = attemptOf(id);
  if (!a) return;
  const line = el.querySelector(`[id="sb-line-${CSS.escape(id)}"]`);
  if (line) line.textContent = lineOf(a, today());
}

function wireRecord(el, ctx, a) {
  const id = a.id;
  wireJournalButton(el.querySelector('#sb-journal'), () => attemptOf(id)?.journal.label || '', choice => { commit(l => patchAttempt(l, id, { journal: { id: choice.id || '', label: choice.label } })); redraw(); });
  el.querySelectorAll('.sb-record [data-f]').forEach(input => input.addEventListener('change', () => {
    commit(l => patchAttempt(l, id, { [input.dataset.f]: input.value.trim() }));
    readouts(el, id);
  }));
  el.querySelectorAll('.sb-record [data-file]').forEach(sel => sel.addEventListener('change', () => {
    const key = sel.dataset.file;
    commit(l => patchAttempt(l, id, { [key]: refOf(sel.value, files.manuscripts, attemptOf(id)?.[key]) }));
    readouts(el, id);
  }));
  wireDateField(el, 'sb-sent', 'Submitted on');
  el.querySelector('#sb-sent')?.addEventListener('change', e => {
    const at = e.target.value, sent = sentEvent(attemptOf(id));
    commit(l => sent ? patchEvent(l, id, sent.id, { at }) : at ? addEvent(l, id, { kind: 'submitted', at }) : l);
    redraw();
  });
  wireDateField(el, 'sb-chase', 'Chase on');
  el.querySelector('#sb-chase')?.addEventListener('change', e => {
    const at = e.target.value;
    // a new day after the earlier chase task was ticked done is a new chase: the done task stays done, a new one is made
    commit((l, s) => { const before = attemptOf(id); const done = (s.todos || []).some(t => t.id === before?.chaseTaskId && t.done);
      return patchAttempt(l, id, { chaseOn: at, ...(done && at ? { chaseTaskId: '' } : {}) }); });
    readouts(el, id);
  });
  el.querySelector('#sb-remove').onclick = () => removeSubmission(id);
  el.querySelector('#sb-next').onclick = () => planNext();
  el.querySelector('#sb-read').onclick = () => { const x = attemptOf(id); if (x) readComments(x); };
  const outcome = el.querySelector('#sb-outcome');
  outcome.onclick = () => showMenu(outcome, outcomeMenu(attemptOf(id)), { align: 'end' });
  el.querySelectorAll('[data-sb-ev-more]').forEach(b => b.onclick = () => {
    const x = attemptOf(id), e = x?.events.find(y => y.id === b.dataset.sbEvMore);
    if (!e) return;
    showMenu(b, [
      { label: 'Edit…', run: () => recordOutcome(x, e.kind, e) },
      '-',
      { label: 'Remove', danger: true, run: () => { commit(l => removeEvent(l, id, e.id)); redraw(); } },
    ], { align: 'end' });
  });
}

// ---- commands ---------------------------------------------------------------------------------------------------------------------
const OUTCOMES = [['revise', 'Revision requested…'], ['revised', 'Revision sent…'], '-', ['accepted', 'Accepted…'], ['rejected', 'Rejected…'],
  ['desk', 'Rejected without review…'], ['withdrawn', 'Withdrawn…'], '-', ['published', 'Published…']];
function outcomeMenu(a) {
  if (!a) return [];
  const planned = statusOf(a).kind === 'planned';
  return [...(planned ? [{ label: 'Submitted…', run: () => recordOutcome(a, 'submitted') }, '-'] : [{ label: 'Status', submenu: statusMenu(a) }, '-']),
    ...OUTCOMES.map(o => o === '-' ? o : { label: o[1], run: () => recordOutcome(a, o[0]) })];
}
/**
 * Status: the editorial system's own status lines, the submission's system first (its lines at the top level), the others by system,
 * then Other status… for words not listed. A line picked is recorded today; its day is changed with the history row's Edit….
 */
function statusMenu(a) {
  const groups = phraseGroups(a.system), mine = a.system && groups[0]?.match.test(a.system) ? groups[0] : null;
  const pick = ([phrase, stage]) => ({ label: phrase, run: () => { commit(l => addEvent(l, a.id, { kind: 'status', at: today(), phrase, stage })); redraw(); } });
  const others = groups.filter(g => g !== mine).map(g => ({ label: g.system, submenu: g.phrases.map(pick) }));
  return [...(mine ? [...mine.phrases.map(pick), '-'] : []), ...others, '-', { label: 'Other status…', run: () => recordOutcome(a, 'status') }];
}

/** Makes the chosen journal the target, keeping the other journals after it. */
const makeTarget = (s, choice) => setJournals(s, [choice.label, ...[targetJournal(s), ...otherJournals(s)].filter(j => j && j !== choice.label)], choice);

/** Change target journal…: the journal the paper is headed for (also Settings > General), the earlier target kept among the others. */
async function changeJournal() {
  const choice = await chooseJournal({ current: targetJournal(get()) || '' });
  if (!choice?.label) return;
  const before = journalSnapshot(get());
  update(st => makeTarget(st, choice));
  redraw();
  sayTarget(before);
}

async function addSubmission() {
  await loadFiles();
  const s = get(), target = targetJournal(s);
  let journal = target ? { id: '', label: target } : null;
  const go = await formDialog({ id: 'submission-add', title: 'Add submission', tier: 'M', confirm: 'Add',
    body: `<div class="an-settings">
        ${formField('Journal', journalButton('sb-a-journal', journal?.label || '', 'Journal'))}
        ${formField('Submitted on', dateField('sb-a-at', today(), 'Submitted on'))}
        ${formField('Manuscript sent', fileSelect('sb-a-file', files.manuscripts, files.manuscripts[0] || null), { span: 2 })}
      </div>`,
    onMount: d => {
      wireDateField(d, 'sb-a-at', 'Submitted on');
      wireJournalButton(d.querySelector('#sb-a-journal'), () => journal?.label || '', choice => { journal = { id: choice.id || '', label: choice.label }; });
    },
    submit: (form, d) => {
      if (!journal) { d.querySelector('#sb-a-journal')?.focus(); return undefined; }
      return { at: d.querySelector('#sb-a-at')?.value || '', file: d.querySelector('#sb-a-file')?.value || '' };
    } });
  if (!go || !journal) return;
  const before = journalSnapshot(get());
  let made = null;
  commit((l, st) => {
    const next = addAttempt(l, { journal, at: go.at, file: refOf(go.file, files.manuscripts, null) });
    made = next.at(-1).id;
    if (!targetJournal(st)) makeTarget(st, journal);   // the first journal named is the target; later ones are for the person to promote
    return next;
  });
  open = made; redraw();
  sayTarget(before);
}
/**
 * Read journal email…: the email a journal sent (pasted) becomes an event on its submission, found by its manuscript number or journal,
 * or a new submission; the manuscript number and editorial system are filled where the submission has none (lib/journal-email.mjs).
 * The same check as the assistant's proposals (proposalFor) decides what may be written.
 */
async function readEmail() {
  let got = null;
  const ok = await formDialog({ id: 'submission-email', title: 'Read journal email', tier: 'M', confirm: 'Record',
    body: `${formField('Email', '<textarea id="sb-email-text" rows="12" aria-label="Email"></textarea>')}<p class="note" id="sb-email-error" role="alert" hidden></p>`,
    submit: async (form, d) => {
      const fail = t => { const e = d.querySelector('#sb-email-error'); e.textContent = t; e.hidden = !t; return undefined; };
      const text = d.querySelector('#sb-email-text').value;
      if (!text.trim()) return fail('Paste the email');
      const { emailProposal } = await import('../lib/journal-email.mjs');
      const p = emailProposal(text, normaliseSubmissions(get().submissions), { today: today() });
      if (p.error) return fail(p.error);
      const v = proposalFor(p.payload, get().submissions, today());
      if (v.error) return fail(v.error);
      got = { v, read: p.read }; return true;
    } });
  if (!ok || !got) return;
  const { v, read } = got;
  commit(l => {
    let next = applyProposal(l, v.data);
    const a = v.data.attemptId ? next.find(x => x.id === v.data.attemptId) : next.at(-1), patch = {};
    if (a && !a.manuscriptId && read.manuscriptId) patch.manuscriptId = read.manuscriptId;
    if (a && !a.system && read.system) patch.system = read.system;
    return a && Object.keys(patch).length ? patchAttempt(next, a.id, patch) : next;
  });
  redraw(); shown?.ctx.say?.(v.label);
}
/** One line in the title bar when a submission made its journal the target (lib/journal-context.mjs). */
function sayTarget(before) { const msg = targetChangeNotice(before, get()); if (msg) shown?.ctx.say?.(msg); }

async function planNext() {
  const choice = await chooseJournal();
  if (!choice?.label) return;
  const before = journalSnapshot(get());
  let made = null;
  commit((l, st) => { const next = addAttempt(l, { journal: { id: choice.id || '', label: choice.label }, at: today(), kind: 'planned' }); made = next.at(-1).id; makeTarget(st, choice); return next; });
  open = made; redraw();
  sayTarget(before);
}

async function removeSubmission(id) {
  const a = attemptOf(id);
  if (!a) return;
  const point = undoPoint();
  commit(l => removeAttempt(l, id));
  open = null; redraw();
  offerUndo(point, `Removed the submission to ${label(a)}`, () => redraw());
}

function readComments(a) {
  const e = letterToRead(a);
  if (!e) return;
  const id = a.id;
  openResponses({ journal: label(a), manuscriptId: a.manuscriptId, letter: e.letter, onRound: roundId => { commit(l => patchEvent(l, id, e.id, { roundId })); } }, k => shown?.ctx.go(k));
}

/** The dialog for one outcome ('desk' is a rejection without review); `event` edits an event that is there. */
async function recordOutcome(a, kind, event = null) {
  if (!a) return;
  await loadFiles();
  const desk = kind === 'desk' || (kind === 'rejected' && event?.desk);
  const k = kind === 'desk' ? 'rejected' : kind;
  const title = desk ? 'Rejected without review' : k === 'status' ? 'Status' : WORD[k] || 'Outcome';
  const letter = ['revise', 'rejected', 'accepted'].includes(k), sends = k === 'submitted' || k === 'revised';
  const e = event || {};
  const phraseField = k === 'status' ? `${formField('Status', `<input id="sb-o-phrase" list="sb-o-phrases" value="${esc(e.phrase || '')}" placeholder="Under review" autocomplete="off">`)}<datalist id="sb-o-phrases">${[...new Set(phraseGroups(a.system).flatMap(g => g.phrases.map(([w]) => w)))].map(w => `<option value="${esc(w)}"></option>`).join('')}</datalist>` : '';
  const fieldsHtml = `${phraseField}<div class="an-settings">
        ${formField('Date', dateField('sb-o-at', e.at ?? today(), 'Date'))}
        ${k === 'revise' ? formField('Response due', dateField('sb-o-due', e.due || '', 'Response due', 'No date')) : ''}
        ${k === 'published' ? `${formField('DOI', `<input id="sb-o-doi" value="${esc(e.doi || '')}" spellcheck="false" autocomplete="off">`)}${formField('Citation', `<input id="sb-o-note" value="${esc(e.note || '')}" autocomplete="off">`)}` : formField('Note', `<input id="sb-o-note" value="${esc(e.note || '')}" placeholder="${k === 'revise' ? 'Minor revision' : k === 'rejected' ? 'Out of scope' : ''}" autocomplete="off">`)}
        ${sends ? formField(k === 'submitted' ? 'Manuscript sent' : 'Revised manuscript', fileSelect('sb-o-file', files.manuscripts, e.file || (k === 'submitted' ? a.file : null) || files.manuscripts[0] || null)) : ''}
        ${letter ? formField('Letter file', fileSelect('sb-o-file', files.letters, e.file || null)) : ''}
      </div>
      ${letter ? formField('Decision letter', `<textarea id="sb-o-letter" rows="6" spellcheck="false">${esc(e.letter || '')}</textarea>`) : ''}
      ${k === 'rejected' && !event ? '<label class="ui-check"><input type="checkbox" id="sb-o-addnote"><span>Add a note</span></label>' : ''}`;
  const go = await formDialog({ id: 'submission-outcome', title, tier: 'M', confirm: 'Save', body: fieldsHtml,
    onMount: d => { wireDateField(d, 'sb-o-at', 'Date'); if (k === 'revise') wireDateField(d, 'sb-o-due', 'Response due'); },
    submit: (form, d) => {
      const val = sel => d.querySelector(sel)?.value ?? '';
      if (k === 'status' && !val('#sb-o-phrase').trim()) { d.querySelector('#sb-o-phrase')?.focus(); return undefined; }
      return { phrase: val('#sb-o-phrase').trim(), at: val('#sb-o-at'), due: val('#sb-o-due'), doi: val('#sb-o-doi').trim(), note: val('#sb-o-note').trim(), letter: val('#sb-o-letter'), file: val('#sb-o-file'), addNote: !!d.querySelector('#sb-o-addnote')?.checked };
    } });
  if (!go) return;
  const choices = letter ? files.letters : files.manuscripts;
  const data = { kind: k, at: go.at, ...(k === 'status' ? { phrase: go.phrase, stage: stageOfPhrase(go.phrase) } : {}), ...(desk ? { desk: true } : {}), ...(k === 'revise' ? { due: go.due } : {}), ...(go.doi ? { doi: go.doi } : {}),
    note: go.note, ...(letter ? { letter: go.letter } : {}), ...((letter || sends) ? { file: refOf(go.file, choices, e.file) } : {}) };
  const id = a.id;
  commit((l, s) => {
    const next = event ? patchEvent(l, id, event.id, data) : addEvent(l, id, data);
    if (k === 'submitted' && data.file) return patchAttempt(next, id, { file: data.file });
    // the person asked for a note in Notes (owner, 2026-10-11): one dated note for the co-authors, never written unasked
    if (go.addNote) {
      const at = new Date().toISOString(), name = `Rejected by ${label(a)}`;
      const text = [`# ${name}`, '', day(go.at) || go.at, go.note ? `\n${go.note}` : '', go.letter.trim() ? `\n> ${go.letter.trim().split('\n').join('\n> ')}` : ''].join('\n');
      s.projectNotes = [...normaliseNotes(s.projectNotes), { id: `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, title: name, customTitle: true, text, template: '', at, updated: at }];
    }
    return next;
  });
  redraw();
}

/** Opens an attempt's record (the layout sweep and the fixture reach the record with it). */
export function showAttempt(id) {
  open = id || null;
  if (open) mode = 'journals';
}
/** Arrival from Needs attention (lib/arrive.mjs): a revision due or a chase opens the journal attempt it is about. */
export function arrive(a) { if ((a?.kind === 'revision-due' || a?.kind === 'chase') && a.ids?.[0]) showAttempt(a.ids[0]); return false; }
/** The dialogs, for the layout sweep's openers (tools/ui-regression/surfaces.json): Add submission, and one outcome of an attempt. */
export const addDialog = () => addSubmission();
export const outcomeDialog = (id, kind) => recordOutcome(attemptOf(id), kind);
