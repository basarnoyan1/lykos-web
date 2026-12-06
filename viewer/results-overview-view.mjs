// The Summary page's Overview (plan §4.15j, "A complete summary", items 6-20): the page it opens on. The headline results, the review in
// numbers, what is not finished, what changed since the previous page, how the decisions were made and checked, AI use, the number check,
// the records not included (counts by reason only), author data requests, the reporting checklist, the study-level data, a citation of this
// snapshot and the abbreviations; and the reader's own notes, kept in this browser. Everything is drawn from what lib/results-page.mjs and
// lib/results-report.mjs made at export: nothing here computes from the research data.
import { lib_html$esc as esc } from "../boot.mjs";
import { lib_dates$day as day } from "../boot.mjs";
import { lib_ui_components$disclosure as disclosure, lib_ui_components$uiLink as uiLink } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow } from "../boot.mjs";

const num = n => Number(n || 0).toLocaleString('en-US');
const plural = (n, w, ws = `${w}s`) => `${num(n)} ${n === 1 ? w : ws}`;
const or = (v, none = 'Not stated') => esc(v == null || v === '' ? none : String(v));

// ---- Downloads: a data: URL, never a blob (WebKit refuses a blob:null URL from a file:// page) -----------------------------------------
/** A file the reader takes: a link with a data: URL that the reader presses (a download a script starts is held back by Chromium's guard
 *  against automatic downloads after the first). */
const fileLink = (name, text, type, attrs = '') => `<a class="ui-link link" href="data:${type};charset=utf-8,${encodeURIComponent(text)}" download="${esc(name)}"${attrs}><span class="ui-link-label">${esc(name)}</span></a>`;
const fileStem = snap => String(snap.about.project || 'Project').replace(/[\\/:*?"<>|]+/g, ' ').trim();

// ---- Reader notes (item 20): kept in this browser's storage for the page, which may be absent; exported as a file -----------------------
const notesKey = snap => `lykos-reader-notes:${snap.about.project || ''}`;
export function notesOf(snap) { try { return JSON.parse(localStorage.getItem(notesKey(snap)) || '{}') || {}; } catch { return null; } }
function keepNote(snap, key, label, text) {
  try {
    const all = notesOf(snap) || {};
    if (String(text).trim()) all[key] = { on: label, note: String(text), at: new Date().toISOString() }; else delete all[key];
    localStorage.setItem(notesKey(snap), JSON.stringify(all));
    return true;
  } catch { return false; }
}
/** A note's field for a pane: the reader's note on `label`, kept as it is typed. */
export function noteField(snap, key, label) {
  const all = notesOf(snap), kept = all?.[key]?.note || '';
  return `<section class="rv-note"><h4>Your note</h4><textarea id="rv-note" class="ui-input" rows="4" aria-label="${esc(`Your note on ${label}`)}" data-rv-note="${esc(key)}" data-rv-note-on="${esc(label)}">${esc(kept)}</textarea>`
    + `<p class="meta" id="rv-note-state">${esc(all ? 'Kept in this browser until you export it from Overview' : 'This browser keeps nothing for this file: copy the note before you close it')}</p></section>`;
}
export function wireNote(snap, root) {
  const f = root.querySelector('#rv-note'); if (!f) return;
  f.oninput = () => { if (!keepNote(snap, f.dataset.rvNote, f.dataset.rvNoteOn, f.value)) root.querySelector('#rv-note-state').textContent = 'Not kept: this browser keeps nothing for this file'; };
}
/** A pane for the reader's note on a study, an output or the manuscript; `sections` ([[key, label]]) lets the note be on one part. */
export function openNote(ctx, key, label, sections = []) {
  const pick = sections.length ? `<div class="ui-field"><label for="rv-note-on">Part</label><select id="rv-note-on" class="ui-select">${[[key, label], ...sections].map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join('')}</select></div>` : '';
  const pane = ctx.showPane({ title: `Note on ${label}`, body: `${pick}<div id="rv-note-host">${noteField(ctx.snap, key, label)}</div>` });
  wireNote(ctx.snap, pane);
  const sel = pane.querySelector('#rv-note-on');
  if (sel) sel.onchange = () => { const l = sel.options[sel.selectedIndex].text; pane.querySelector('#rv-note-host').innerHTML = noteField(ctx.snap, sel.value, l); wireNote(ctx.snap, pane); };
  return pane;
}

// ---- The parts ------------------------------------------------------------------------------------------------------------------------
/** "E7: Not a primary trial report, 103; …" as [[reason, n]]. */
const reasonsOf = text => String(text || '').split(/;\s*/).map(x => /^(.*?),\s*(\d+)$/.exec(x.trim())).filter(Boolean).map(m => [m[1], Number(m[2])]);
function excludedHtml(snap, ctx) {
  const d = snap.flow?.data || {}, a = reasonsOf(d.dbr_excluded), b = reasonsOf(d.other_excluded);
  const left = snap.report?.leftOut || [];
  let html = '<h2>Not included</h2>';
  if (a.length || b.length) {
    const all = [...new Set([...a, ...b].map(([r]) => r))];
    const n = (xs, r) => xs.find(([x]) => x === r)?.[1] ?? 0;
    html += `<h3>Excluded at full text, by reason</h3>${ctx.cellTable('Reports excluded at full text, by reason', ['Reason', 'Databases and registers', 'Other methods'],
      all.map(r => `<tr><td>${esc(r)}</td><td>${num(n(a, r))}</td><td>${num(n(b, r))}</td></tr>`)
        .concat(`<tr><td>Total</td><td>${num(a.reduce((x, [, y]) => x + y, 0))}</td><td>${num(b.reduce((x, [, y]) => x + y, 0))}</td></tr>`))}`;
  } else html += '<p>No reasons recorded for reports excluded at full text</p>';
  const waiting = left.filter(t => /await|ongoing|pending/i.test(t.title));
  html += `<p>${esc(waiting.length ? `Awaiting classification: ${waiting.map(t => plural(t.rows, 'record')).join(', ')}` : 'Awaiting classification: none recorded')}</p>`;
  if (left.length) html += ctx.pairsOf(left.map(t => [t.title, esc(`${plural(t.rows, 'row')}${t.reasons.length ? `: ${t.reasons.slice(0, 8).map(([r, n]) => `${r} ${num(n)}`).join('; ')}` : ''}`)]));
  return `${html}<p class="meta">The records themselves are not in this page</p>`;
}
function unfinished(snap) {
  const r = snap.report || {}, c = snap.sourceCounts || {}, nc = r.numberCheck, d = r.declarations || {};
  const rows = [
    ['Studies without a risk-of-bias judgement', snap.studies.filter(s => !s.rob?.overall).length],
    ['Values not checked against the papers', Math.max(0, (c.total || 0) - (c.checked || 0))],
    ['Values without a person check', Math.max(0, (c.total || 0) - (c.person || 0))],
    ['Verification lists with no check recorded', r.process && !r.process.checked ? r.process.lists.length : 0],
    ['Manuscript numbers not traced', nc ? (nc.unmatched || 0) + (nc.unplaced || 0) : null],
    ['Statements not stated', ['registration', 'funding', 'conflicts', 'data', 'contributions'].filter(k => !d[k]).length],
    ['Tables and figures not placed in the paper', snap.outputs.filter(o => !o.place?.label).length],
    ['Checklist items not reviewed', r.checklist ? r.checklist.items.filter(i => !i[3]).length : null],
  ].filter(([, n]) => n);
  return rows;
}
function changesHtml(snap, ctx) {
  const c = snap.changes;
  if (!c) return '<p>Not compared: this copy was not written over an earlier page</p>';
  if (c.failed) return '<p>Not compared: the earlier page could not be read</p>';
  if (c.first) return '<p>This is the first page: there is no earlier page to compare</p>';
  const parts = [['Studies', c.studies], ['Values', c.groups], ['Tables and figures', c.outputs], ['Manuscript sections', c.sections]];
  const line = d => ['added', 'removed', 'changed'].filter(k => (typeof d?.[k] === 'number' ? d[k] : d?.[k]?.length)).map(k => `${k[0].toUpperCase()}${k.slice(1)}: ${typeof d[k] === 'number'
    ? `${plural(d[k], 'study', 'studies')}, no longer included and not named here` : `${d[k].slice(0, 12).join('; ')}${d[k].length > 12 ? `; and ${d[k].length - 12} more` : ''}`}`).join('. ');
  const rows = parts.map(([k, d]) => [k, line(d)]).filter(([, v]) => v);
  return `<p class="meta">${esc(`Since the page of ${day(c.since) || 'an earlier day'}`)}</p>${rows.length ? ctx.pairsOf(rows.map(([k, v]) => [k, esc(v)])) : '<p>Nothing the page shows has changed</p>'}`;
}
function processHtml(snap, ctx) {
  const p = snap.report?.process;
  if (!p) return '';
  const lists = p.lists.map(l => [l.name || l.kind, esc(`${l.items != null ? plural(l.items, 'item') : `a ${Math.round((l.rate || 0) * 100)}% sample`}, ${l.people ? plural(l.people, 'person', 'people') : 'no one assigned'}${l.independent ? ', independently' : ''}`)]);
  return `<h2>Process and agreement</h2>${ctx.pairsOf([
    ['Screening decisions', esc(`${num(p.screening.decisions)}${p.screening.byModel ? `, ${num(p.screening.byModel)} first proposed by a model` : ''}`)],
    ['Screening in duplicate', esc(p.screening.duplicate ? `${num(p.screening.duplicate)} records` : 'Not done in duplicate')],
    ['Agreement (Cohen\'s kappa)', esc(p.kappa?.value != null ? `${Number(p.kappa.value).toFixed(2)} over ${num(p.kappa.n)} records` : 'Not computed: no records decided by two people')],
    ['Value checks recorded', esc(`${num(p.checked)}${p.reconciled ? `, ${num(p.reconciled)} reconciled` : ''}`)],
    ['Risk of bias', esc(`${plural(p.rob.records, 'record')} appraised${p.rob.second ? ', with a second reviewer' : ', one reviewer'}`)],
    ...lists])}`;
}
function checklistHtml(snap, ctx) {
  const c = snap.report?.checklist;
  if (!c) return '';
  const STATE = { done: 'Reported', na: 'Not applicable' };
  const done = c.items.filter(i => i[3] === 'done').length;
  const body = `${c.fallback ? `<p class="meta">${esc(`${c.name}: the checklist for this review's type, as no other was chosen`)}</p>` : ''}`
    + `<div class="rv-wide">${ctx.cellTable(`${c.name} checklist`, ['Item', 'Topic', 'In the app', 'Shown here'], c.items.map(([id, sec, text, st, by, where]) =>
      `<tr><td>${esc(id)}</td><td>${esc(sec)}<span class="meta"> ${esc(text)}</span></td><td>${esc(STATE[st] || 'Not reviewed')}</td><td>${esc(by ? `${by}${where ? `, ${where}` : ''}` : '–')}</td></tr>`))}</div>`;
  return disclosure({ id: 'rv-checklist', title: `${c.name} checklist`, meta: `${done} of ${c.items.length} reported; ${c.items.filter(i => i[4]).length} shown in this page`, body });
}
/** The headline results: the first group of the pooled results (the Syntheses page's own order). */
function headlines(snap, ctx) {
  const a = snap.report?.methods?.analyses || [];
  if (!a.length) return '<p>No pooled result</p>';
  const first = a.filter(x => x.group === a[0].group);
  return `<div class="rv-wide">${ctx.cellTable(first[0].group || 'Pooled results', ['Analysis', 'k', 'Estimate (95% CI)', 'Prediction interval'],
    first.map(x => `<tr><td>${esc(x.title)}</td><td>${esc(x.k ?? '–')}</td><td>${esc(x.estimate || '–')}</td><td>${esc(x.pi || '–')}</td></tr>`))}</div>`
    // the pointer is a link to where they are (UX review item 17)
    + (a.length > first.length ? `<p class="meta">${uiLink({ label: `${a.length - first.length} more pooled results`, attrs: { 'data-rv-methods': '' } })} under Protocol, Methods as run</p>` : '');
}
function numbersHtml(snap, ctx) {
  const d = snap.flow?.data || {}, a = snap.about;
  const n = k => (Number.isFinite(Number(d[k])) ? Number(d[k]) : null);
  const rows = [['Records identified', [n('database_results'), n('register_results'), n('citations_results')].some(x => x != null) ? num((n('database_results') || 0) + (n('register_results') || 0) + (n('citations_results') || 0)) : ''],
    ['Duplicates removed', n('duplicates') != null ? num(n('duplicates')) : ''], ['Records screened', n('records_screened') != null ? num(n('records_screened')) : ''],
    ['Full texts assessed', n('dbr_assessed') != null ? num((n('dbr_assessed') || 0) + (n('other_assessed') || 0)) : ''],
    ['Studies included', `${num(a.studies)}${a.reports !== a.studies ? ` (${plural(a.reports, 'report')})` : ''}`], ['Tables and figures', num(a.outputs)]].filter(([, v]) => v !== '');   // the manuscript and the snapshot's day are the head's (UX review item 17)
  return ctx.pairsOf(rows.map(([k, v]) => [k, typeof v === 'string' ? v : esc(v)]));
}
function citeText(snap) {
  const a = snap.about, at = new Date(a.generated);
  const stamp = Number.isNaN(at.getTime()) ? '' : `${at.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
  return `${a.project}. Summary page, snapshot of ${stamp}. Lykos ${a.commit || 'build not recorded'}; content ${a.digest || 'not recorded'}.`;
}
function dataHtml(snap) {
  const d = snap.report?.data || [];
  if (!d.length) return '<p>No study-level data in this page</p>';
  // a row per file: its name a link that hands it over, what it holds beside it (yi and vi: the SMCR and its variance as the review pooled them)
  return uiList({ id: 'rv-data-files', label: 'Study-level data', cols: ['what'], rows: d.map((x, i) => uiRow({
    main: { html: `${x.csv ? fileLink(`${fileStem(snap)} ${x.file}`, x.csv, 'text/csv', ` data-rv-csv="${i}"`) : esc(x.file)}<span class="meta"> ${esc(`${x.name}${x.csv ? (/arm/.test(x.file) ? '; yi and vi, the SMCR and its variance' : '') : '; in the app: the page was over its size'}`)}</span>` },
    cells: [{ col: 'what', kind: 'text', ch: 12, html: esc(plural(x.rows, 'row')) }] })) });
}

/** The reader's notes as files, as they stand when the Overview is drawn: text to read, JSON to merge. */
function notesFiles(snap) {
  const all = notesOf(snap) || {}, kept = Object.values(all), stem = fileStem(snap);
  const text = kept.map(n => `${n.on}\n${n.note}\n(${n.at.slice(0, 16).replace('T', ' ')})\n`).join('\n');
  const json = JSON.stringify({ project: snap.about.project, snapshot: snap.about.generated, digest: snap.about.digest || '', notes: all }, null, 2);
  return uiList({ id: 'rv-notes-files', label: 'Your notes as files', cols: ['what'], rows: [
    uiRow({ main: { html: fileLink(`${stem} notes.txt`, text, 'text/plain', ' data-rv-notes="text"') }, cells: [{ col: 'what', kind: 'text', ch: 12, html: 'To read' }] }),
    uiRow({ main: { html: fileLink(`${stem} notes.json`, json, 'application/json', ' data-rv-notes="json"') }, cells: [{ col: 'what', kind: 'text', ch: 12, html: 'To merge' }] })] });
}

/** The Overview page. */
/**
 * The paper the page is the summary of, at its top (the owner, 18 Nov 2026: "why overview thing does not have the paper name etc"): its
 * title, its authors in one line, then the target journal, the manuscript the page holds and the snapshot's day, as the Protocol has them.
 */
export function paperHead(snap, ctx) {
  const p = snap.protocol || {}, a = snap.about || {}, ms = a.manuscript;
  const title = p.title || a.project || '';
  const names = (p.authors || []).map(x => x.name).filter(Boolean);
  const facts = [['Authors', names.length ? esc(names.join(', ')) : ''], ['Target journal', esc(p.journal || a.journal || '')],
    ['Manuscript', esc(ms ? (ms.version ? `Version ${String(ms.version).replace(/^v/i, '')}` : ms.file || '') : '')], ['Snapshot', esc(a.generated ? day(a.generated) : '')]].filter(([, v]) => v);
  return (title ? `<h2 class="rv-study-title">${esc(title)}</h2>` : '') + (facts.length ? ctx.pairsOf(facts) : '');
}
export function overviewPage(page, ctx) {
  const snap = ctx.snap, r = snap.report || {}, nc = r.numberCheck, q = r.requests, notes = notesOf(snap), noted = notes ? Object.keys(notes).length : 0;
  ctx.titleBar({ title: 'Summary' });
  const todo = unfinished(snap), abbr = r.abbreviations || [];
  const cut = snap.about.cut?.length ? `<p class="meta">${esc(`Left out to keep the page light: ${snap.about.cut.join('; ').toLowerCase()}`)}</p>` : '';
  page.innerHTML = `<div class="rv-doc rv-overview">${paperHead(snap, ctx)}`
    + `<h2>Main results</h2>${headlines(snap, ctx)}`
    + `<h2>The review in numbers</h2>${numbersHtml(snap, ctx)}`
    + `<h2>Not finished</h2>${todo.length ? ctx.pairsOf(todo.map(([k, n]) => [k, esc(num(n))])) : '<p>Nothing left open that the page can count</p>'}`
    + `<h2>Changed since the previous page</h2>${changesHtml(snap, ctx)}`
    + excludedHtml(snap, ctx)
    + processHtml(snap, ctx)
    + `<h2>Use of AI</h2>${r.aiUse ? r.aiUse.split(/\n\n+/).map(p => `<p>${esc(p)}</p>`).join('') : '<p>Not stated</p>'}`
    + `<h2>Number check</h2>${nc ? ctx.pairsOf([['Numbers checked', esc(num(nc.checked))], ['Traced to their source', esc(nc.matched != null ? num(nc.matched) : 'Not stated')],
      ['More than one source', esc(nc.ambiguous != null ? num(nc.ambiguous) : 'Not stated')], ['Not traced', esc(num((nc.unmatched || 0) + (nc.unplaced || 0)))], ['Checked on', esc(nc.date ? day(`${nc.date}T12:00:00Z`) : 'Not stated')]]) : '<p>The manuscript\'s numbers were not checked</p>'}`
    + `<h2>Data requested from authors</h2><p>${esc(q?.papers ? `${plural(q.papers, 'paper')}, ${plural(q.fields, 'field')}, ${q.first === q.last ? `on ${day(`${q.first}T12:00:00Z`)}` : `from ${day(`${q.first}T12:00:00Z`)} to ${day(`${q.last}T12:00:00Z`)}`}` : 'None recorded')}</p>`
    + checklistHtml(snap, ctx)
    + `<h2>Study-level data</h2>${dataHtml(snap)}`
    + `<h2>Your notes</h2><p>${esc(notes ? (noted ? `${plural(noted, 'note')} in this browser` : 'None yet: a study, a value, a table or the manuscript takes a note') : 'This browser keeps nothing for this file')}</p>`
    + (noted ? notesFiles(snap) : '')
    + uiBar({ kind: 'head', label: 'Cite this snapshot', id: 'rv-cite-bar', lead: { title: 'Cite this snapshot', level: 'h2' }, status: { id: 'rv-cite-state', text: '', ch: 24 }, actions: [{ id: 'rv-cite-copy', label: 'Copy citation', role: 'secondary' }] })
    + `<p id="rv-cite">${esc(citeText(snap))}</p>`
    + (abbr.length ? `<h2>Abbreviations</h2>${ctx.pairsOf(abbr.map(([k, v]) => [k, esc(v)]))}` : '')
    + cut + '</div>';
  page.querySelector('[data-rv-methods]')?.addEventListener('click', () => { ctx.go('protocol'); [...document.querySelectorAll('#rv-page h2')].find(h => h.textContent.trim() === 'Methods as run')?.scrollIntoView({ block: 'start' }); });
  const copy = page.querySelector('#rv-cite-copy');
  if (copy) copy.onclick = async () => {
    const state = page.querySelector('#rv-cite-state'), text = citeText(snap);
    let done = false;
    try { await navigator.clipboard.writeText(text); done = true; } catch { /* a file's page may not reach the clipboard */ }
    if (!done) { try { const sel = getSelection(), range = document.createRange(); range.selectNodeContents(page.querySelector('#rv-cite')); sel.removeAllRanges(); sel.addRange(range); done = document.execCommand('copy'); } catch { /* selected for the reader to copy */ } }
    if (state) state.textContent = done ? 'Copied' : 'Selected: copy it with the keyboard';
  };
}

// ---- Print (item 17): the Overview, every study and the protocol's statements, as sections on paper ----------------------------------
/** What the page prints: built when the browser is about to print (beforeprint), shown only on paper. */
export function printHtml(ctx, protocolHtml = '') {
  const snap = ctx.snap, host = document.createElement('div');
  overviewPage(host, { ...ctx, titleBar: () => {} });
  host.querySelectorAll('.ui-bar, [data-rv-csv], #rv-notes-files').forEach(x => x.remove());
  host.querySelectorAll('details').forEach(x => { x.open = true; });
  const studies = ctx.cellTable('Included studies', ['Study', 'Title', 'Year', 'Risk of bias'], snap.studies.map(s => `<tr><td>${esc(s.label)}</td><td>${esc(s.title)}</td><td>${esc(s.year || '–')}</td><td>${esc(s.rob?.overall || 'Not appraised')}</td></tr>`));
  return `<p class="rv-study-title">${esc(snap.about.project)}</p><section><h2>Overview</h2>${host.innerHTML}</section><section><h2>Included studies</h2>${studies}</section><section class="rv-print-protocol">${protocolHtml}</section>`;
}
