// The evidence-check dialog (docs/Evidence_Checks.md, "Dialog" and "Answers", steps 4 and 5): a large dialog over any page that steps through
// the queue of claims (Previous and Next, J and K). Head: the claim, the record card (what is recorded, what is proposed, the value's proof),
// who asked and why. Body: the evidence cards, Supports and Contradicts side by side when the dialog is wide enough (the width engine:
// lib/split-fit.mjs, two columns of at least 360 px, never a breakpoint), one column otherwise, context last. Foot: a note and True, False, Needs more evidence (1, 2, 3). An answer is one change file applied to the
// store in one history entry (one undo), with the follow-on ops lib/evidence-checks.mjs answerOps names.
import { store$get as get, store$update as update, store$viewOnly as viewOnly, store$projectLock as projectLock, store$getVersion as getVersion } from "../boot.mjs";
import { lib_text$esc as esc, lib_text$readableName as readableName } from "../boot.mjs";
import { lib_dates$day as when } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar } from "../boot.mjs";
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { lib_dialog$ask as ask } from "../boot.mjs";
import { reviewDialog } from '../lib/review-dialog.mjs';
import { fitSplit } from '../lib/split-fit.mjs';
import { lib_app_settings$currentPerson as currentPerson } from "../boot.mjs";
import { applyChanges, applyInPlace } from '../lib/change-file.mjs';
import { queueOf, checkById, latestAnswer, answerFile, askedId, askerName, MISSING, VERDICT_NAME, targetValue, recordOfTarget } from '../lib/evidence-checks.mjs';
import { cardColumns } from '../lib/evidence-clips.mjs';
import { headSpec, stripSpec, footSpec } from './evidence-check-bars.mjs';
import { recordCard, pieceCard, clipDrawer, valuePairs, pairOf } from './evidence-clips.mjs';
import { studyName } from '../lib/review-ledger.mjs';

const COL = { supports: 'Supports', contradicts: 'Contradicts', context: 'Context' };
export const personName = s => { const p = currentPerson(s); return String(p.name || p.initials || p.id || '').trim() || 'Owner'; };

/** The queue the dialog steps through: the agents' asks (stored checks), and later the proof checker's (step 7). */
export function queueFor(s, filter = 'agents', { made = null } = {}) {
  if (filter === 'app') return made ? made(s) : [];
  return queueOf(s);
}

/**
 * A state for checking an answer before it reaches the store: the open project's sections as they stand, without those the store left on
 * disk (scenarios, manuscript text: an answer touches none), so applyChanges copies only the sections the answer reads or writes.
 */
function slimState(s) {
  const out = {};
  for (const k of Object.getOwnPropertyNames(s)) { const d = Object.getOwnPropertyDescriptor(s, k); if (!d.get) out[k] = d.value; }
  return out;
}

export { answerFile };

/** Applies an answer to the store as one history entry. Answers { ok } or { error }. */
export function answerInStore(c, args) {
  const cf = answerFile(c, args);
  const tried = applyChanges(slimState(get()), cf, { copyTouched: true });
  if (tried.errors) return { error: tried.errors.join('; ').replace(/^change 1 \(answer_check\): /, '') };
  update(st => { applyInPlace(st, cf); return st; }, { label: `Evidence check: ${VERDICT_NAME[args.verdict]}` });
  return { ok: true };
}

/**
 * The person's own ask (Ask for a check in a cell's or a patient row's details): one quiet ask_check in one history entry, for the person to
 * answer when the evidence is in (an agent may add it). Answers { id } or { error }.
 */
export function askInStore({ claim, target }) {
  const s = get(), by = personName(s), at = new Date().toISOString();
  const cf = { kind: 'lykos-changes', v: 1, by, what: 'Evidence check asked', changes: [{ op: 'ask_check', claim, target, by, at, quiet: true }] };
  const tried = applyChanges(slimState(s), cf, { copyTouched: true });
  if (tried.errors) return { error: tried.errors.join('; ').replace(/^change 1 \(ask_check\): /, '') };
  update(st => { applyInPlace(st, cf); return st; }, { label: 'Evidence check asked' });
  return { id: askedId({ claim, target, by }, at) };
}

/**
 * The app-made checks (lib/evidence-made.mjs), made once per version of the project and of the checker's state: the dialog reads its queue at
 * every draw. Loaded only when the queue opens; nothing is made on an overview or a save.
 */
async function madeSource() {
  const [mk, ps] = await Promise.all([import('../lib/evidence-made.mjs'), import('../lib/proof-state.mjs')]);
  await ps.proofStateReady().catch(() => null);
  let key = null, list = [];
  return s => {
    const proof = ps.proofState();
    if (!key || key.v !== getVersion() || key.proof !== proof) { list = mk.madeChecks(s, { proof }); key = { v: getVersion(), proof }; }
    return list;
  };
}
/**
 * Opens the queue as the shell, the Overview and the details panels do: the agents' asks and the app's own under "From the proof checker".
 * `id` opens one check; with no asked check open, the app's own are shown first. Resolves when it closes.
 */
export async function openQueue(ctx = {}, { id = null } = {}) {
  const made = await madeSource();
  const s = get(), asked = queueOf(s);
  const filter = id && !asked.some(c => c.id === id) && made(s).some(c => c.id === id) ? 'app' : !id && !asked.length && made(s).length ? 'app' : 'agents';
  return openEvidenceChecks(ctx, { id, filter, made });
}

/**
 * Opens the dialog at check `id` (or the first in the queue). `ctx` is the shell's (openDocument, go); `read(rel)` reads a project file's
 * bytes (the open folder's by default; a test's own). Resolves when it closes.
 */
export function openEvidenceChecks(ctx = {}, { id = null, filter = 'agents', made = null, read = null } = {}) {
  const drawer = clipDrawer(read ? { readFile: read } : {});
  let at = 0, ids = [], cur = id, message = '';
  let root = null, closeIt = null;
  const filters = made ? [['agents', 'Asked'], ['app', 'From the proof checker']] : [];

  const locked = () => viewOnly() || Boolean(projectLock());
  function refreshQueue() {
    const s = get(), q = queueFor(s, filter, { made });
    ids = q.map(c => c.id);
    // the position is held by the check's id: an answered check leaves the queue, and the next one takes its place
    const i = cur ? ids.indexOf(cur) : -1;
    at = i >= 0 ? i : Math.min(at, Math.max(0, ids.length - 1));
    cur = ids[at] || null;
    return q;
  }
  const checkNow = q => (cur ? q.find(c => c.id === cur) || checkById(get(), cur) : null);

  function bodyHtml(s, c) {
    if (!c) return `<div class="ec-scroll"><p class="ec-empty">No claims to check</p></div>`;
    const asked = [c.by && c.by !== 'unknown' ? `Asked by ${askerName(c.by)}` : 'Asked', when(c.at)].filter(Boolean).join(', ');
    const cols = cardColumns(c), mine = latestAnswer(c), pairs = valuePairs(s, c);
    const state = [...(c.state === 'stale' && mine ? [`${VERDICT_NAME[mine.verdict]} by ${mine.person}, ${when(mine.at)}, changed since`] : []), ...(c.fresh ? ['New evidence since the last answer'] : [])];
    const col = role => (cols[role].length ? `<section class="ec-col" data-ec-role="${role}" aria-label="${COL[role]}"><h3>${COL[role]}</h3>${cols[role].map(p => pieceCard(c, p, pairOf(pairs, p))).join('')}</section>` : '');
    // what is judged comes from the record, not the asker's sentence: a study check is headed by the study's name and its values (the table),
    // each card by the value it proves; the asker's claim, who asked and why are kept in the title's tooltip
    const record = pairs.length ? recordOfTarget(c.target) : '';
    const title = record ? studyName(s, record) : c.claim;
    const ask = [pairs.length ? 'Does the paper report these values?' : 'Does the evidence support this?', ...state].join(' ');
    const tip = [c.claim, asked, c.why].filter(Boolean).join('\n');
    return `<div class="ec-scroll" tabindex="-1">
      <section class="ec-claim" aria-label="Claim"><h2 class="ec-title" id="ec-claim" title="${esc(tip)}">${esc(title)}</h2>
        <p class="ec-meta">${esc(ask)}</p></section>
      ${recordCard(s, c)}
      <div class="ec-cols${cols.supports.length && cols.contradicts.length ? '' : ' ec-cols-one'}">${col('supports')}${col('contradicts')}${col('context')}</div>
    </div>`;
  }
  function draw() {
    const s = get(), q = refreshQueue(), c = checkNow(q), mine = c?.answers?.[personName(s)];
    // the focus stays in the dialog through a redraw (its keys are heard there): on the same control, else on the body
    const had = root.contains(document.activeElement) ? document.activeElement.id : '';
    const strip = stripSpec({ filter, filters });
    root.innerHTML = `<header class="rv-edge">${uiBar(headSpec({ at, total: ids.length }))}${strip ? uiBar(strip) : ''}</header>${bodyHtml(s, c)}${c ? `<footer class="rv-edge">${uiBar(footSpec({ mine: c.state === 'stale' ? '' : mine?.verdict || '', disabled: locked() }))}</footer>` : ''}`;
    if (message) say(message);
    const cols = root.querySelector('.ec-cols');
    if (cols) fitSplit(cols, 736);   // Supports and Contradicts side by side while both are at least 360 px wide
    if (c) drawer.draw(root, c);
    root.querySelector('.ec-scroll')?.scrollTo(0, 0);
    const back = had && root.querySelector(`#${CSS.escape(had)}`);
    (back && !back.disabled ? back : root.querySelector('.ec-scroll'))?.focus({ preventScroll: true });
  }
  // a refusal (the answer could not be applied, a note is needed) is said once, at the top of the body, until the next step
  function say(text) {
    message = text;
    root.querySelector('#ec-say')?.remove();
    if (text) root.querySelector('.ec-scroll')?.insertAdjacentHTML('afterbegin', `<p class="ec-note" id="ec-say" role="alert">${esc(text)}</p>`);
  }
  const go = d => { if (!ids.length) return; at = Math.max(0, Math.min(ids.length - 1, at + d)); cur = ids[at]; message = ''; draw(); };

  async function answer(verdict, anchor) {
    if (locked()) return;
    const s = get(), c = checkNow(refreshQueue());
    if (!c) return;
    const note = String(root.querySelector('#ec-note')?.value || '').trim();
    let value = '', missing = '';
    if (verdict === 'false') {
      const chosen = await falseValue(s, c, anchor);
      if (chosen === null) return;
      value = chosen;
    }
    if (verdict === 'more') {
      missing = await new Promise(resolve => showMenu(anchor, MISSING.map(([k, label]) => ({ label, run: () => resolve(k) })), { onClose: () => setTimeout(() => resolve(null), 0) }));
      if (!missing) return;
      if (missing === 'other' && !note) { say('Say in the note what is missing'); root.querySelector('#ec-note')?.focus(); return; }
    }
    const r = answerInStore(c, { person: personName(s), verdict, value, note, missing });
    if (r.error) { say(r.error); return; }
    message = '';
    // the answered check leaves the queue: the next one is at the same place
    const next = ids[at + 1] || ids[at - 1] || null;
    cur = next;
    draw();
  }
  /** False's corrected value: a menu of the check's options (and for screening the other decisions), "No corrected value", or one typed. */
  async function falseValue(s, c, anchor) {
    const now = String(targetValue(s, c.target) ?? '');
    const kind = c.target.kind;
    const opts = kind === 'screening' ? ['include', 'exclude', 'uncertain'].filter(d => d !== c.proposed?.value)
      : [...new Set(c.options || [])].filter(v => v !== now);
    if (kind === 'study' || kind === 'free' || kind === 'manuscript') return '';
    return new Promise(resolve => {
      let picked = false;
      const pick = v => { picked = true; resolve(v); };
      showMenu(anchor, [...opts.map(v => ({ label: v, run: () => pick(v) })), ...(opts.length ? ['-'] : []),
        ...(kind !== 'screening' ? [{ label: 'Type the value…', run: async () => { picked = true; const v = await ask('Correct value', { value: opts[0] || now, confirm: 'Save' }); resolve(v == null ? null : String(v).trim()); } }] : []),
        { label: 'No corrected value', run: () => pick('') }], { onClose: () => setTimeout(() => { if (!picked) resolve(null); }, 0) });
    });
  }

  function onClick(e) {
    const b = e.target.closest('button, a[data-ec-goto]');
    if (!b || !root.contains(b)) return;
    if (b.id === 'ec-close') return closeIt(null);
    // one page of the checks still waiting, their clips drawn into it (views/evidence-export.mjs); the dialog stays open
    if (b.id === 'ec-export') { b.disabled = true; import('./evidence-export.mjs').then(m => m.exportEvidence(read ? { read } : {})).catch(err => say(`Not exported: ${err.message || err}`)).finally(() => { b.disabled = false; }); return; }
    if (b.id === 'ec-prev') return go(-1);
    if (b.id === 'ec-next') return go(1);
    if (b.dataset.verdict) return answer(b.dataset.verdict, b);
    if (b.dataset.ecFilter) { filter = b.dataset.ecFilter; cur = null; at = 0; message = ''; return draw(); }
    if (b.dataset.ecGoto) { e.preventDefault(); return root.querySelector(`[data-ec-card="${b.dataset.ecGoto}"]`)?.scrollIntoView({ block: 'nearest' }); }
    if (b.dataset.ecOpen) return openSource(Number(b.dataset.ecOpen));
  }
  function openSource(i) {
    const c = checkNow(refreshQueue()), p = c?.evidence?.[i];
    if (!p) return;
    // the record whose PDF this is, however the path was written (escapes, Unicode form, a leading ./): it opens in the pane over this page,
    // never as a Files tab (5 Dec 2026, Başar: an Open that moved him to Files left no way back)
    const norm = v => readableName(String(v || '')).normalize('NFC').replace(/^\.?\//, '');
    const src = norm(p.source), same = r => { r = norm(r); return !!r && r === src; };
    // exact first; a path written differently only when exactly one record's stored path is the same file once decoded; never a bare file
    // name or a folder suffix (two records may hold PDFs of one name in different folders): otherwise the quoted file itself opens in Files)
    const papers = get().papers || [], loose = papers.filter(x => same(x.pdfRel));
    const paper = papers.find(x => x.pdfRel === p.source || x.pdf === p.source) || (loose.length === 1 ? loose[0] : null);
    const page = Number(p.where?.page || p.locator?.page) || null;
    closeIt(null);
    if (paper && (/pdf/.test(p.kind) || /\.pdf$/i.test(src)) && ctx.openDocument) ctx.openDocument(paper.id, page ? { page, ...(p.quote ? { quote: p.quote } : {}) } : null);
    else import('./files.mjs').then(m => { ctx.go?.('files'); m.show?.(p.source); });
  }
  function onKey(e) {
    // the page under the dialog hears none of its keys (Screening's I, E, U, a list's arrows)
    e.stopPropagation();
    if (e.key === 'Escape' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) { if (e.key === 'Enter' && e.target.id === 'ec-note') e.preventDefault(); return; }
    const k = e.key.toLowerCase();
    if (k === 'j') { e.preventDefault(); go(-1); }
    else if (k === 'k') { e.preventDefault(); go(1); }
    else if (k === 'n') { e.preventDefault(); root.querySelector('#ec-note')?.focus(); }
    else if (k === '1' || k === '2' || k === '3') {
      const b = root.querySelector(`[data-verdict="${['true', 'false', 'more'][Number(k) - 1]}"]`);
      if (b && !b.disabled) { e.preventDefault(); answer(b.dataset.verdict, b); }
    }
  }
  return reviewDialog({ id: 'evidence-checks', label: 'Claims to check', html: '', onMount: (d, close) => {
    root = d.querySelector('.rv-body'); closeIt = close;
    d.addEventListener('click', onClick);
    d.addEventListener('keydown', onKey);
    d.addEventListener('close', () => drawer.release(), { once: true });
    draw();
  } }).finally(() => drawer.release());
}
