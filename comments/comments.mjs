// The Comments and authors page (comments.html): a Word document's comments and tracked changes with the names on them. A comment's
// text, author and initials and a change's author are edited in place; a name is replaced everywhere from the People column, on every
// comment and change, the file's properties and Word's list of people. The file is read and written in this browser
// (lib/docx-authors.mjs, which loads when the page is idle or when a file comes first); nothing leaves it.
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow, lib_ui_actions$uiRowEnd as uiRowEnd } from "../boot.mjs";
import { lib_icons$icon as icon } from "../boot.mjs";
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { fitSplit, fitSteps } from '../lib/split-fit.mjs';
import { lib_dates$plural as plural } from "../boot.mjs";
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_paging$pageOf as pageOf, lib_paging$pager as pager, lib_paging$PAGE_SIZE as PAGE_SIZE, lib_paging$EDITOR_PAGE_SIZE as EDITOR_PAGE_SIZE } from "../boot.mjs";
import "../boot.mjs";
import "../boot.mjs";

let C = null, coreLoad = null;
const core = () => (coreLoad ||= import('../lib/docx-authors.mjs').then(m => (C = m)));
(window.requestIdleCallback || (f => setTimeout(f, 300)))(() => core());

const $ = id => document.getElementById(id);
const S = {
  name: '', pkg: null, before: null, model: null, busy: '', error: '', note: '', saved: true,
  view: 'comments', who: null, kind: '', pages: { comments: 1, changes: 1 }, rename: null,
};
const NONAME = '(no name)';
const nameText = n => (n ? n : NONAME);

// ---- the file ---------------------------------------------------------------------------------------------------------------------
// A document's turn: a file opened while another is still being read wins, and the slower answer is dropped.
let gen = 0;
async function open(file) {
  if (!(await mayLeave())) return;
  S.error = ''; S.busy = 'Reading';
  draw();
  const my = ++gen;
  try {
    await core();
    const pkg = await C.openPackage(new Uint8Array(await file.arrayBuffer()));
    if (my !== gen) return;
    const before = C.scanReview(pkg);
    Object.assign(S, { name: file.name, pkg, before, model: C.copyModel(before), note: '', saved: true, who: null, kind: '', pages: { comments: 1, changes: 1 }, rename: null,
      view: before.comments.length || !before.changes.length ? 'comments' : 'changes' });
  } catch (e) {
    if (my !== gen) return;
    S.error = /zip|archive|header|Word/i.test(e.message) ? 'This file is not a Word document (.docx).' : e.message;
    S.pkg = null;
  }
  S.busy = '';
  draw();
}
// a page that asked nothing would lose the edits to a second file dropped by mistake
async function mayLeave() {
  if (!S.pkg || S.saved || !edits().total) return true;
  const { confirmAsk } = await import('../lib/dialog.mjs');
  return confirmAsk('Leave your edits?', { detail: `${plural(edits().total, 'edit', 'edits')} to ${S.name} are not downloaded yet.`, confirm: 'Leave them', danger: true });
}
async function reset() {
  if (!(await mayLeave())) return;
  gen++;
  Object.assign(S, { name: '', pkg: null, before: null, model: null, error: '', busy: '', note: '', saved: true, who: null, rename: null });
  draw();
}
async function download() {
  if (!S.model) return;
  try {
    const blob = await C.writeReview(S.pkg, S.before, S.model);
    const name = `${S.name.replace(/\.docx$/i, '')} (edited).docx`;
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    S.saved = true; S.note = `Downloaded ${name}.`;
  } catch (e) { S.note = `The file could not be written: ${e.message}`; }
  drawHead(); drawLine();
}

// ---- edits ------------------------------------------------------------------------------------------------------------------------
const edits = () => (S.model && C ? C.editsOf(S.before, S.model) : { total: 0 });
const priorComment = id => S.before.comments.find(c => c.id === id);
const commentEdited = c => { const b = priorComment(c.id); return !!b && (b.text !== c.text || b.author !== c.author || b.initials !== c.initials); };
const changed = () => { S.saved = false; S.note = ''; };
function renameAll(from, to, initials) {
  to = to.trim();
  if (!to) { S.note = 'Type the new name first.'; drawLine(); return; }
  const counts = C.authorsOf(S.model).find(p => p.name === from);
  const n = C.renameEverywhere(S.model, from, to, { initials });
  S.rename = null;
  if (n) {
    changed();
    if (S.who === from) S.who = to;
    S.note = `Replaced ${nameText(from)} with ${to}: ${whatCarries(counts)}.`;
  }
  draw();
  live(S.note);
}
function undoAll() { S.model = C.copyModel(S.before); S.saved = true; S.note = 'Every edit undone.'; S.rename = null; draw(); }
function undoComment(id) {
  const c = S.model.comments.find(x => x.id === id), b = priorComment(id);
  if (!c || !b) return;
  Object.assign(c, { text: b.text, author: b.author, initials: b.initials });
  drawBody(); drawHead();
}
/** What carries a name, in words: "1 comment, 5 tracked changes and the file's properties". */
function whatCarries(p) {
  if (!p) return 'nothing';
  const parts = [p.comments && plural(p.comments, 'comment', 'comments'), p.changes && plural(p.changes, 'tracked change', 'tracked changes'),
    p.props && "the file's properties", !p.comments && !p.changes && !p.props && p.people && "Word's list of people"].filter(Boolean);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] || 'nothing';
}

// ---- drawing ----------------------------------------------------------------------------------------------------------------------
const live = text => { const el = $('ca-live'); if (el) { el.textContent = ''; requestAnimationFrame(() => { el.textContent = text || ''; }); } };
const when = d => { const t = Date.parse(d); return Number.isFinite(t) ? new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; };

function drawHead() {
  const head = $('ca-head'); if (!head) return;
  if (!S.pkg) { head.innerHTML = ''; return; }
  const n = edits().total;
  head.innerHTML = uiBar({ kind: 'head', label: 'Comments and authors', stack: false, lead: { title: S.name, level: 'h1', id: 'ca-title' },
    message: { id: 'ca-count', text: n ? `${plural(n, 'edit', 'edits')}${S.saved ? ', downloaded' : ''}` : '' },
    actions: [{ id: 'ca-open', label: 'Open another', icon: 'import' },
      { id: 'ca-download', label: 'Download edited file', icon: 'download', role: 'primary', disabled: !n }],
    overflow: [{ id: 'ca-undo-all', label: 'Undo every edit', disabled: !n }, { id: 'ca-reset', label: 'Close document' }] });
}
function drawLine() { const el = $('ca-line'); if (el) el.textContent = S.note || ''; }

function names() {
  const all = new Set([...C.authorsOf(S.model).map(p => p.name), ...C.authorsOf(S.before).map(p => p.name)].filter(Boolean));
  return `<datalist id="ca-names">${[...all].sort((a, b) => a.localeCompare(b)).map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>`;
}

function commentCard(c, byId) {
  const b = priorComment(c.id), edited = commentEdited(c), parent = c.parent ? byId.get(c.parent) : null;
  const meta = [when(c.date), parent ? `Reply to ${esc(nameText(parent.author))}` : '', c.done ? '<span class="ca-tag" data-tone="good">Resolved</span>' : '',
    c.part && !c.part.endsWith('document.xml') ? `<span class="ca-tag">${esc(C.partLabel(c.part))}</span>` : '',
    edited ? `<span class="ca-tag" data-tone="accent">Edited</span> <button type="button" class="link" data-undo-comment="${esc(c.id)}">Undo</button>` : ''].filter(Boolean).join(', ');
  const rows = Math.min(12, Math.max(3, c.text.split('\n').length + 1));
  return `<article class="ca-comment" data-comment="${esc(c.id)}"${parent ? ' data-reply' : ''}${edited ? ' data-edited' : ''} aria-label="Comment by ${esc(nameText(c.author))}">`
    + `<div class="ca-who"><label class="field ui-field ca-author"><span>Author</span><input list="ca-names" autocomplete="off" value="${esc(c.author)}" data-c-author="${esc(c.id)}"${b.author !== c.author ? ' data-was="' + esc(b.author) + '"' : ''}></label>`
    + `<label class="field ui-field ca-initials"><span>Initials</span><input autocomplete="off" maxlength="9" value="${esc(c.initials)}" data-c-initials="${esc(c.id)}"></label></div>`
    + (meta ? `<p class="ca-meta">${meta}</p>` : '')
    + (c.anchor ? `<p class="ca-on">${esc(c.anchor)}</p>` : '')
    + `<label class="field ui-field"><span>Text</span><textarea class="ca-text" rows="${rows}" data-c-text="${esc(c.id)}">${esc(c.text)}</textarea></label>`
    + (c.rich ? `<p class="ca-note">${icon('warn')}This comment holds a table, picture, link, field or tracked change. Its author can be changed safely; editing its text keeps the words only.</p>` : '')
    + '</article>';
}
function commentsHtml() {
  const all = S.model.comments, list = all.filter(c => S.who === null || c.author === S.who);
  if (!list.length) return `<p class="ca-empty">${all.length ? `No comments by ${esc(nameText(S.who))}.` : 'This document has no comments.'}</p>`;
  const { items, page, pages } = pageOf(list, S.pages.comments, EDITOR_PAGE_SIZE);
  S.pages.comments = page;
  const byId = new Map(all.map(c => [c.id, c]));
  return `<div class="ca-comments" role="list" aria-label="Comments">${items.map(c => `<div role="listitem">${commentCard(c, byId)}</div>`).join('')}</div>`
    + pager({ id: 'ca-comments-pager', page, pages, total: list.length, label: 'comments', size: EDITOR_PAGE_SIZE });
}
const shownChanges = () => S.model.changes.map((c, i) => ({ c, i })).filter(({ c }) => (S.who === null || c.author === S.who) && (!S.kind || c.group === S.kind));
function changesHtml() {
  const all = S.model.changes, list = shownChanges();
  if (!list.length) return `<p class="ca-empty">${all.length ? 'No tracked changes match.' : 'This document has no tracked changes.'}</p>`;
  const { items, page, pages } = pageOf(list, S.pages.changes, PAGE_SIZE);
  S.pages.changes = page;
  const rows = items.map(({ c, i }) => {
    const was = S.before.changes[i]?.author, tone = c.group === 'ins' || c.tag === 'w:moveTo' ? 'ca-ins' : c.group === 'del' || c.tag === 'w:moveFrom' ? 'ca-del' : '';
    return `<tr${was !== c.author ? ' data-edited' : ''}><td>${esc(c.kind)}</td><td>${c.text ? `<span class="${tone}">${esc(c.text)}</span>` : ''}</td><td>${esc(c.where)}</td><td>${esc(when(c.date))}</td>`
      + `<td><input list="ca-names" autocomplete="off" aria-label="Author of this change" value="${esc(c.author)}" data-ch="${i}"></td></tr>`;
  }).join('');
  return `<div class="ui-table-region" role="region" aria-label="Tracked changes" tabindex="0"><table class="ca-changes"><thead><tr><th scope="col">Change</th><th scope="col">Text</th><th scope="col">Where</th><th scope="col">Date</th><th scope="col">Author</th></tr></thead><tbody>${rows}</tbody></table></div>`
    + pager({ id: 'ca-changes-pager', page, pages, total: list.length, label: 'changes', size: PAGE_SIZE });
}

function renameHtml() {
  const p = C.authorsOf(S.model).find(x => x.name === S.rename);
  if (!p) { S.rename = null; return ''; }
  const ini = p.initials[0] || '';
  return `<div class="ca-rename" id="ca-rename-box" role="group" aria-labelledby="ca-rename-title"><p id="ca-rename-title"><b>Replace ${esc(nameText(p.name))} everywhere</b></p>`
    + `<div class="ca-rename-fields"><label class="field ui-field"><span>New name</span><input id="ca-new-name" autocomplete="off" list="ca-names" value="${esc(p.name)}"></label>`
    + `<label class="field ui-field"><span>Initials</span><input id="ca-new-initials" autocomplete="off" maxlength="9" value="${esc(ini)}" placeholder="${esc(C.initialsOf(p.name))}"></label></div>`
    + `<p class="ca-meta">On ${esc(whatCarries(p))}. Picking a name already in the file merges the two.</p>`
    + uiBar({ kind: 'foot', label: 'Rename', actions: [{ id: 'ca-rename-cancel', label: 'Cancel' }, { id: 'ca-rename-go', label: 'Replace everywhere', role: 'primary' }] })
    + '</div>';
}
function sideHtml() {
  const people = C.authorsOf(S.model);
  const head = uiBar({ kind: 'head', label: 'People', stack: false, lead: { title: 'People', level: 'h2', id: 'ca-people-title' } });
  const rows = people.map((p, i) => uiRow({ attrs: { 'data-person': String(i) },
    main: { html: `<span class="ca-person">${esc(nameText(p.name))}</span>`, detail: [esc(whatCarries(p)), S.who === p.name ? 'shown alone' : ''], wrap: true },
    end: uiRowEnd({ primary: { id: `ca-rename-${i}`, label: 'Rename', attrs: { 'data-rename': String(i) } }, more: { label: `More for ${nameText(p.name)}`, attrs: { 'data-person-more': String(i) } } }) }));
  return (S.rename !== null ? renameHtml() : '')
    + uiList({ id: 'ca-people', label: 'People', head, headroom: true, rows, empty: '<p class="ca-empty">No names in this file.</p>' });
}
function drawSide() { const side = $('ca-side'); if (side) { const at = side.scrollTop; side.innerHTML = sideHtml(); side.scrollTop = at; } const dl = $('ca-names'); if (dl) dl.outerHTML = names(); }

const HOME = $('ca-body').innerHTML;
function home(body) {
  body.innerHTML = HOME;
  if (S.busy === 'Reading') {
    body.querySelector('.ca-drop-mark').innerHTML = '<span class="ui-progress-ring" aria-hidden="true"></span>';
    body.querySelector('.ca-drop-title').textContent = 'Reading the document';
    body.querySelector('#ca-open-empty').disabled = true;
  }
  if (S.error) body.querySelector('#ca-drop').insertAdjacentHTML('beforeend', `<p class="ca-drop-error" role="alert">${icon('warn')}<span>${esc(S.error)}</span></p>`);
}
const KIND_ALL = 'All kinds';
const kindName = () => (S.kind ? C.KIND_GROUPS.find(([k]) => k === S.kind)?.[1] : KIND_ALL);
function drawBody() {
  const body = $('ca-body');
  body.toggleAttribute('data-empty', !S.pkg);
  if (!S.pkg) { home(body); return; }
  const kept = [...body.querySelectorAll(':scope > .ca-main, :scope > .ca-side')].map(e => e.scrollTop);
  const views = [['comments', 'Comments', S.model.comments.length || ''], ['changes', 'Tracked changes', S.model.changes.length || '']];
  const actions = [];
  if (S.view === 'changes' && S.model.changes.length) actions.push({ id: 'ca-kind', label: kindName(), menu: true });
  if (S.who !== null) actions.push({ id: 'ca-everyone', label: 'Show everyone', icon: 'close', role: 'quiet' });
  const bar = uiBar({ kind: 'head', stack: false, label: 'Show', cls: 'ca-views', message: { id: 'ca-filter', text: S.who !== null ? `Only ${nameText(S.who)}` : '' },
    view: { id: 'ca-view', label: 'Show', attr: 'data-ca-view', kind: 'segmented', value: S.view, items: views }, actions });
  body.innerHTML = `<div class="ca-main"><p class="ca-line" id="ca-line" aria-live="polite">${esc(S.note)}</p>${bar}${S.view === 'changes' ? changesHtml() : commentsHtml()}${names()}</div>`
    + `<aside class="ca-side" id="ca-side" aria-label="People">${sideHtml()}</aside>`;
  body.querySelectorAll(':scope > .ca-main, :scope > .ca-side').forEach((e, i) => { if (kept[i]) e.scrollTop = kept[i]; });
}
function draw() { drawHead(); drawBody(); }

// ---- events -----------------------------------------------------------------------------------------------------------------------
const picker = Object.assign(document.createElement('input'), { type: 'file', accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document', hidden: true });
document.body.append(picker);
picker.addEventListener('change', () => { if (picker.files[0]) open(picker.files[0]); picker.value = ''; });
const personAt = i => C.authorsOf(S.model)[Number(i)];
function startRename(p) { S.rename = p.name; drawSide(); const f = $('ca-new-name'); if (f) { f.focus(); f.select(); } }
const showOnly = name => { S.who = name; S.pages = { comments: 1, changes: 1 }; drawBody(); };
document.addEventListener('click', e => {
  const b = e.target.closest?.('button');
  if (!b) { if (e.target.closest?.('#ca-drop')) picker.click(); return; }
  if (b.disabled) return;
  const id = b.id;
  if (id === 'ca-open' || id === 'ca-open-empty' || b.closest('#ca-drop')) picker.click();
  else if (id === 'ca-download') download();
  else if (id === 'ca-undo-all') undoAll();
  else if (id === 'ca-reset') reset();
  else if (b.dataset.caView) { if (S.view !== b.dataset.caView) { S.view = b.dataset.caView; S.note = ''; drawBody(); } }
  else if (b.dataset.page && b.closest('#ca-comments-pager, #ca-changes-pager')) {
    const which = b.closest('#ca-comments-pager') ? 'comments' : 'changes';
    S.pages[which] = Number(b.dataset.page); drawBody();
    document.querySelector('.ca-main')?.scrollTo({ top: 0 });
  }
  else if (id === 'ca-kind') showMenu(b, [['', KIND_ALL], ...C.KIND_GROUPS].map(([k, label]) => {
    const n = S.model.changes.filter(c => (S.who === null || c.author === S.who) && (!k || c.group === k)).length;
    return { label: `${label} (${n})`, checked: S.kind === k, run: () => { S.kind = k; S.pages.changes = 1; drawBody(); } };
  }), { focusChecked: true });
  else if (id === 'ca-everyone') showOnly(null);
  else if (b.dataset.rename !== undefined) { const p = personAt(b.dataset.rename); if (p) startRename(p); }
  else if (b.dataset.personMore !== undefined) {
    const p = personAt(b.dataset.personMore); if (!p) return;
    showMenu(b, [{ label: S.who === p.name ? 'Show everyone' : 'Show only theirs', run: () => showOnly(S.who === p.name ? null : p.name) },
      { label: 'Replace this name everywhere', run: () => startRename(p) }]);
  }
  else if (id === 'ca-rename-cancel') { S.rename = null; drawSide(); }
  else if (id === 'ca-rename-go') renameAll(S.rename, $('ca-new-name')?.value || '', $('ca-new-initials')?.value || '');
  else if (b.dataset.undoComment) undoComment(b.dataset.undoComment);
});
// a comment's text follows each keystroke (no redraw: the field keeps the caret); names are taken when a field is left or Enter pressed,
// and the People column is drawn again for them
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset?.cText !== undefined) {
    const c = S.model.comments.find(x => x.id === t.dataset.cText); if (!c) return;
    c.text = t.value; changed();
    t.closest('.ca-comment')?.toggleAttribute('data-edited', commentEdited(c));
    drawHead();
  } else if (t.id === 'ca-new-name') { const ini = $('ca-new-initials'); if (ini) ini.placeholder = C.initialsOf(t.value); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset?.cAuthor !== undefined || t.dataset?.cInitials !== undefined) {
    const c = S.model.comments.find(x => x.id === (t.dataset.cAuthor ?? t.dataset.cInitials)); if (!c) return;
    if (t.dataset.cAuthor !== undefined) {
      const to = t.value.trim();
      if (to === c.author) return;
      c.author = to;
      // a comment by someone else takes their initials (as Word gives them), unless the initials were typed for this comment
      const known = S.model.comments.find(x => x !== c && x.author === to && x.initials);
      const ini = known ? known.initials : C.initialsOf(to);
      c.initials = ini;
      const box = t.closest('.ca-comment')?.querySelector('[data-c-initials]'); if (box) box.value = ini;
    } else c.initials = t.value.trim();
    changed();
    t.closest('.ca-comment')?.toggleAttribute('data-edited', commentEdited(c));
    drawHead(); drawSide();
  } else if (t.dataset?.ch !== undefined) {
    const i = Number(t.dataset.ch), c = S.model.changes[i]; if (!c) return;
    const to = t.value.trim(); if (to === c.author) return;
    c.author = to; changed();
    t.closest('tr')?.toggleAttribute('data-edited', to !== S.before.changes[i]?.author);
    drawHead(); drawSide();
  }
});
document.addEventListener('keydown', e => {
  if (e.target.closest?.('#ca-rename-box')) {
    if (e.key === 'Enter') { e.preventDefault(); $('ca-rename-go')?.click(); }
    else if (e.key === 'Escape') { e.preventDefault(); S.rename = null; drawSide(); }
  } else if (e.key === 'Enter' && e.target.matches?.('input[data-c-author], input[data-c-initials], input[data-ch]')) { e.preventDefault(); e.target.blur(); }
});
addEventListener('beforeunload', e => { if (S.pkg && !S.saved && edits().total) { e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('dragover', e => { e.preventDefault(); document.body.toggleAttribute('data-drop', true); });
document.addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.removeAttribute('data-drop'); });
document.addEventListener('drop', e => { e.preventDefault(); document.body.removeAttribute('data-drop'); const f = e.dataTransfer?.files?.[0]; if (f) open(f); });
fitSplit($('ca-body'), 900);   // below 900px the People column comes under the list
fitSteps(document.querySelector('.ca-brand'), 'crumb', [[640, 'full']], 'short');
$('ca-body').setAttribute('data-ready', '');   // page-fresh.js: the page's script has run
