// Opening a study from wherever it is named.
//
// A study appears in six tables. Clicking it should always do the same thing:
// show the record — its citation, where it stands in this review and its
// abstract — with the PDF one button away when there is one, and a way to find
// one when there is not. Not nothing, which is what an inert label gives.
//
// The section's head is the study's label, Open PDF when a document is there,
// and one More (Edit reference; Close study when it was opened from a table or
// figure, as Escape does). Under it one quiet citation line and the title.
// "In this review" says each stage's state in words and goes to it (plan §2,
// "A study in Details").
import { nonEnglishLanguage } from './languages.mjs';
import { retrievePaper, canRetrievePaper } from './paper-download.mjs';
import { lib_native$inDesktop as inDesktop } from "../boot.mjs";
import { store$get as get, store$update as update, store$abstractsLoading as abstractsLoading, store$sectionLoaded as sectionLoaded, store$need as need } from "../boot.mjs";
import { journalContext } from './journal-context.mjs';
import { studyCells, notesOf } from './record-index.mjs';
import { lib_cells$addressOf as addressOf, lib_cells$patientReports as patientReports, lib_cells$columnsOf as columnsOf } from "../boot.mjs";
import { lib_patient_cases$casesOf as casesOf } from "../boot.mjs";
import { hasDocument, openStudy } from './study-navigation.mjs';
export { hasDocument, openStudy, wireStudies } from './study-navigation.mjs';
import { lib_bib_names$authorLine as authorLine, lib_bib_names$authorList as authorList } from "../boot.mjs";
import { lib_html$esc as esc } from "../boot.mjs";
import { lib_dates$plural as plural, lib_dates$day as day } from "../boot.mjs";
import { filesOf, provenanceLine, wantsDownloadFacts, downloadFactsOf, addKnown } from './file-origin.mjs';
import { editReference } from './reference-editor.mjs';
import { lib_ui_components$disclosure as disclosure, lib_ui_components$uiLink as uiLink } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar } from "../boot.mjs";
import { abstractParts, journalShort, previewProblem } from './paper-presentation.mjs';
export { citationLine, journalShort } from './paper-presentation.mjs';
import { lib_manuscript$numbering as numbering } from "../boot.mjs";
import { templateById } from './templates.mjs';
import { lib_screen$screeningStarted as screeningStarted, lib_screen$isIncluded as isIncluded } from "../boot.mjs";
import { instrumentFor } from './study-instrument.mjs';
import { lib_rob_review$effectiveAnswers as effectiveAnswers, lib_rob_review$STUDY as STUDY, lib_rob_review$OVERALL as OVERALL } from "../boot.mjs";
import { itemsMet, gradeBy, isChecklist } from './appraisal-summary.mjs';
import { lib_appraisal_custom$scoreMark as scoreMark } from "../boot.mjs";
import { verdictMark, verdictTone } from './appraisal-mark.mjs';
import { studyCitations, readReferences } from './study-citations.mjs';
import { lib_outcomes$PRIMARY as PRIMARY } from "../boot.mjs";
import { analysesOf, studyValues, studyRob, studyFiles, studyUses, usesReady } from './study-hub.mjs';
import { lib_lazy$lazyModule as lazyModule } from "../boot.mjs";
// the package's tables and figures number their works with the text (lib/package-cites.mjs); loaded on first use, off the start-up graph
const packageCites = lazyModule(() => import('./package-cites.mjs'), 'the package citations');
const expectedNotice = lazyModule(() => import('./expected-notice.mjs'), 'the expected files');

/**
 * Only http(s) addresses become links. A record's url arrives from an external
 * API, and escaping an href does nothing about a `javascript:` scheme — the
 * scheme has to be checked, not the characters.
 */
const safeHref = u => {
  try {
    if (typeof u !== 'string' || !u.trim()) return null;
    const url = new URL(u);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch { return null; }
};

/** A record's external addresses, in the order a reader would try them. */
function links(p) {
  const out = [];
  if (p.doi) out.push({ label: 'DOI', href: `https://doi.org/${encodeURI(String(p.doi))}` });
  if (p.pmid) out.push({ label: 'PubMed', href: `https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(p.pmid)}/` });
  const own = safeHref(p.url);
  if (own && !out.some(l => l.href === own)) out.push({ label: 'Source', href: own });
  return out.filter(l => safeHref(l.href));
}

/** The reference as a reader looks for it: the title, up to six authors, then the journal with year, volume, issue and pages. */
function publicationHtml(p, refLinks) {
  const all = authorList(p.authors), names = all.slice(0, 6).map(n => authorLine([n])).join(', '), shown = all.length > 6 ? `${names}, et al.` : names;
  const issue = `${p.year || ''}${p.volume ? `;${p.volume}${p.issue ? `(${p.issue})` : ''}` : ''}${p.pages ? `:${p.pages}` : ''}`;
  const source = [String(p.journal || '').trim() || journalShort(p), issue].filter(Boolean).join(', ');
  return `<div class="study-pub">
    ${p.title ? `<p class="study-title" title="${esc(p.title)}">${esc(p.title)}</p>` : ''}
    <p class="study-authors">${esc(shown || 'Authors not recorded')}</p>
    <p class="study-source">${esc(source || 'Journal not recorded')}</p>
    ${refLinks.length ? `<p class="study-links">${refLinks.map(l => `<a href="${esc(l.href)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`).join('')}</p>` : ''}
  </div>`;
}

/** Citations in this review: the included studies this one cites and those that cite it, each a link to its Details, and the map. */
export function citationsHtml(st, p) {
  const c = studyCitations(st, p);
  const readLink = n => uiLink({ id: 'study-read-refs', label: `Read reference lists (${plural(n, 'study', 'studies')})`, attrs: { 'data-read-refs': '' } });
  const status = '<span class="meta" data-refs-status role="status"></span>';
  if (!c.read) {
    const n = c.unread.length + (p.doi || p.pmid ? 1 : 0);
    return `<section class="study-cites"><h4>Citations in this review</h4>
      ${n ? `<p class="meta">Not read yet. ${readLink(n)} ${status}</p>` : '<p class="meta">No DOI or PMID to look up</p>'}</section>`;
  }
  // two typed lists at the text size of the page, one study a line, each opening that study; a long list shows its first ten
  if (!c.cites.length && !c.citedBy.length) return `<section class="study-cites"><h4>Citations in this review</h4>
    <p class="meta">It cites no other study in the review, and none cites it</p>
    ${c.unread.length ? `<p class="meta">${esc(`${plural(c.unread.length, 'other study', 'other studies')} not read yet.`)} ${readLink(c.unread.length)} ${status}</p>` : ''}
  </section>`;
  const SHOWN = 10;
  const link = (x, side, i) => uiLink({ id: `study-cite-${side}-${i}`, label: x.label || x.title || 'Untitled', attrs: { 'data-study-peek': x.id } });
  const list = (xs, side) => {
    if (!xs.length) return '<span class="meta">None in this review</span>';
    const head = xs.slice(0, SHOWN).map((x, i) => link(x, side, i)).join('<br>');
    if (xs.length <= SHOWN) return head;
    return `${head}${disclosure({ id: `study-cite-${side}-more`, title: `${xs.length - SHOWN} more`, body: xs.slice(SHOWN).map((x, i) => link(x, side, i + SHOWN)).join('<br>') })}`;
  };
  return `<section class="study-cites"><h4>Citations in this review</h4>
    <dl class="props study-cite-list" data-cite-list><dt>Cites (${c.cites.length})</dt><dd>${list(c.cites, 'cites')}</dd><dt>Cited by (${c.citedBy.length})</dt><dd>${list(c.citedBy, 'by')}</dd></dl>
    ${c.unread.length ? `<p class="meta">${esc(`${plural(c.unread.length, 'other study', 'other studies')} not read yet.`)} ${readLink(c.unread.length)} ${status}</p>` : ''}
  </section>`;
}

const WORD = { include: 'Included', exclude: 'Excluded', maybe: 'Uncertain', uncertain: 'Uncertain' };

/**
 * The study's patient rows, from the stored data (lib/cells.mjs patientReports): { id, name, values, also } each, in case order, or null
 * while the patient section is still to be read. `values` are the typed values of the table's group, time and event columns (the Strategy,
 * the follow-up with its unit, the event as the column's name or "No …"); `also` names the other reports of a patient reported in several
 * papers (lib/patient-cases.mjs). 5 Dec 2026, Başar: the study's Details show its patients.
 */
export function studyPatients(st, p) {
  if (!sectionLoaded('participants')) return null;
  const rows = patientReports(st, { study: p.id });
  if (!rows.length) return { rows: [], any: patientReports(st).length > 0 };
  const cols = columnsOf(st, 'patients'), role = r => cols.find(c => c.role === r);
  const group = role('group'), time = role('time'), event = role('event');
  const unit = c => (String(c?.name || '').match(/\(([^)]+)\)\s*$/) || [])[1] || '';
  const papers = new Map((st.papers || []).map(x => [String(x.id), x])), inCase = new Map();
  for (const c of casesOf(st)) for (const m of c.members) inCase.set(String(m.id), c);
  const num = v => { const n = Number.parseFloat(v); return Number.isFinite(n) ? n : 1e9; };
  const yes = v => v === true || /^(yes|true|1)$/i.test(String(v ?? '').trim());
  const blank = v => v == null || String(v).trim() === '';
  // the columns the values come from, named as the table names them (the study page draws them as a table's head)
  const shown = [group, time, event].filter(Boolean), columns = shown.map(c => String(c.name || c.label || c.id).replace(/\s*\([^)]*\)\s*$/, '') + (c === time && unit(time) ? ` (${unit(time)})` : ''));
  const out = rows.map(r => {
    const cell = c => (blank(r[c.id]) ? '' : c === time ? `${r[c.id]}` : c === event ? (yes(r[c.id]) ? 'Yes' : 'No') : String(r[c.id]));
    const values = [];
    if (group && !blank(r[group.id])) values.push(String(r[group.id]));
    if (time && !blank(r[time.id])) values.push(`${r[time.id]}${unit(time) ? ` ${unit(time)}` : ''}`);
    if (event && !blank(r[event.id])) values.push(yes(r[event.id]) ? String(event.name) : `No ${String(event.name).toLowerCase()}`);
    const c = inCase.get(String(r.id));
    const also = c ? c.members.filter(m => String(m.study_id) !== String(p.id)).map(m => papers.get(String(m.study_id))?.label || String(m.study_id)) : [];
    const name = !blank(r.case_no) ? `Case ${r.case_no}` : !blank(r.label) ? String(r.label) : 'Patient';
    return { id: String(r.id), name, values, cells: shown.map(cell), also: [...new Set(also)], order: num(r.case_no) };
  }).sort((a, b) => a.order - b.order);
  return { rows: out, any: true, columns };
}

/**
 * Where a study stands in this review, one row per stage that has something to say: { key, label, text, verdict?, item? }.
 * `key` is the view the row opens and `item` where in it: the screening stage, or the analysis. A stage the study never reached (an excluded record's
 * appraisal) is left out; Notes only when there are some. Pure over the state.
 */
export function reviewRows(st, p) {
  const out = [], inReview = !screeningStarted(st) || isIncluded(st, p.id);
  const ta = st.screening?.[p.id]?.decision, ft = st.fulltext?.[p.id]?.decision;
  out.push({ key: 'screening', label: 'Screening', text: WORD[ft] ? `${WORD[ft]} at full text` : WORD[ta] ? `${WORD[ta]} at title and abstract` : 'Not screened',
    item: WORD[ft] ? 'ft' : 'ta' });

  // Values by the table that holds them; a study in a table group (the Library's "Table 1"… collections) names it.
  const cells = studyCells(st, p.id).map(r => [addressOf(r)]);
  if (cells.length || inReview) {
    const byTable = new Map();
    for (const [key] of cells) {
      const field = key.slice(p.id.length + 1), dot = field.indexOf('.');
      const t = dot > 0 && templateById(field.slice(0, dot), st) ? field.slice(0, dot) : 'default';
      byTable.set(t, (byTable.get(t) || 0) + 1);
    }
    const groups = (st.collections || []).filter(c => /^c-table-\d+$/.test(c.id) && (c.members || []).includes(p.id)).map(c => c.name);
    const where = byTable.size === 1 ? templateById([...byTable.keys()][0], st)?.name || 'Study data' : `${byTable.size} tables`;
    out.push({ key: 'extraction', label: 'Extraction', part: cells.length ? 'values' : null,
      text: cells.length ? `${plural(cells.length, 'value')} in ${where}${groups.length ? ` (${groups.join(', ')})` : ''}` : 'No values extracted' });
  }

  const tool = instrumentFor(st, p.id);
  const a = effectiveAnswers(st, p.id, tool.id, STUDY).answers || {};
  const judged = tool.domains.filter(d => a[d.id]).length;
  if (judged || inReview) {
    const verdict = !judged ? '' : isChecklist(tool) ? gradeBy(itemsMet(a, tool).pct, st.appraisalRule) || '' : a[OVERALL] || scoreMark(tool, a) || '';
    out.push({ key: 'appraisal', label: 'Appraisal', part: judged ? 'rob' : null, text: `${tool.name}: ${judged ? `${judged} of ${tool.domains.length}` : 'not started'}`, verdict });
  }

  // The analyses with a result, and those that pooled this study (lib/study-hub.mjs).
  const { results, used } = analysesOf(st, p);
  if (results.length && (used.length || inReview)) {
    const total = `${results.length} ${results.length === 1 ? 'analysis' : 'analyses'}`;
    const first = (used[0] || results[0]).o;
    out.push({ key: 'analysis', label: 'Analyses', text: used.length ? `In ${used.length} of ${total}` : `Not in any of ${total}`,
      item: first.id === PRIMARY ? 'pairwise' : `pairwise:${first.id}` });
  }

  const notes = notesOf(st, p.id).length;
  if (notes) out.push({ key: 'notes', label: 'Notes', text: plural(notes, 'note') });
  return out;
}


const stageLink = (r, label = r.text) => uiLink({ id: `study-result-${r.key}`, label,
  attrs: { 'data-study-view': r.key, ...(r.item ? { 'data-study-item': r.item } : {}) } });
const plainRow = (label, value) => `<dl class="study-stage"><dt>${esc(label)}</dt><dd>${value}</dd></dl>`;
const detailRow = (part, title, metaHtml, lead = '') => disclosure({ id: `study-part-${part}`, title, metaHtml, className: 'study-part',
  attrs: { 'data-study-part': part }, body: lead + '<div class="study-part-body" data-study-body></div>' });

function reviewHtml(st, p, hasDoc, pdfStatus, held) {
  const rows = reviewRows(st, p), analysis = rows.find(r => r.key === 'analysis');
  const stages = rows.filter(r => r !== analysis).map(r => {
    if (!r.part) return plainRow(r.label, stageLink(r));
    const status = esc(r.text) + (r.verdict ? ` <span class="rob-verdict">${verdictMark(r.verdict)}<span class="rob-final" data-tone="${verdictTone(r.verdict) || 'empty'}">${esc(r.verdict)}</span></span>` : '');
    return detailRow(r.part, r.label, status, stageLink(r, `Open ${r.label.toLowerCase()}`));
  }).join('');
  const reports = studyFiles(st, p).companions.length;
  const otherFiles = held.filter(f => f.role !== 'article').length;
  const fileSummary = [hasDoc ? 'PDF attached' : '', otherFiles ? plural(otherFiles, hasDoc ? 'other file' : 'file') : '',
    reports ? plural(reports, 'linked report') : ''].filter(Boolean).join(', ');
  const provenance = held.map(f => `<p class="meta study-pdf" data-file-provenance${f.from?.url ? ` title="${esc(f.from.url)}"` : ''}>${esc(provenanceLine(f, day, { role: true }))}</p>`).join('');
  const files = fileSummary ? detailRow('files', 'Files', esc(fileSummary), pdfStatus + provenance) : plainRow('Files', pdfStatus);
  const uses = analysis || st.outputs?.length
    // the row's own value, never blank: the analyses' line, else what it opens to (the tables and figures are read only when it is opened:
    // a survival-only review such as the glioma one has no pooled analysis, so "No analysis run" would read as false)
    ? detailRow('uses', 'Where it is used', esc(analysis?.text || (analysesOf(st, p).results.length ? 'Not in any analysis' : 'Tables and figures')), analysis ? stageLink(analysis, 'Open analysis') : '')
    : plainRow('Where it is used', 'None recorded');
  const pts = studyPatients(st, p);
  // (no row until the patient section is read: the panel is drawn again then)
  const patients = !pts ? ''
    : pts.rows.length ? detailRow('patients', 'Patients', esc(plural(pts.rows.length, 'patient')))
      : pts.any ? plainRow('Patients', 'None recorded') : '';
  return stages + patients + files + uses;
}
const VALUES_STEP = 12;
const linkTo = (n, id, label, view, item) => uiLink({ id: `study-${id}-${n}`, label: label || 'Not recorded', attrs: { 'data-study-view': view, ...(item ? { 'data-study-item': item } : {}) } });
const judged = (level) => level ? `<span class="rob-verdict">${verdictMark(level)}<span class="rob-final" data-tone="${verdictTone(level) || 'empty'}">${esc(level)}</span></span>` : '<span class="meta">Not judged</span>';
/** What each part holds, as markup; `shown` is how many values each group has drawn. */
export function partHtml(id, st, p, shown = new Map(), hasDoc = Boolean(p.pdf || p.pdfRel || p.pdfRetrieval?.status === 'preview')) {
  if (id === 'values') {
    const groups = studyValues(st, p);
    if (!groups.length) return '<p class="meta">No values extracted</p>';
    let n = 0;
    return groups.map(g => {
      const upto = shown.get(g.group) || VALUES_STEP, rest = g.rows.length - upto;
      return `<h5>${esc(g.group)}</h5><dl class="props">${g.rows.slice(0, upto).map(r => `<dt title="${esc(r.label)}">${esc(r.label)}</dt><dd>${linkTo(n++, 'value', r.text, 'extraction', r.field)}</dd>`).join('')}</dl>${
        rest > 0 ? `<p class="meta">${uiLink({ id: `study-more-${n}`, label: `Show ${Math.min(rest, VALUES_STEP)} more of ${rest}`, attrs: { 'data-study-more': g.group } })}</p>` : ''}`;
    }).join('');
  }
  if (id === 'rob') {
    const r = studyRob(st, p);
    if (!r) return '<p class="meta">Not appraised</p>';
    // each judgement once: its traffic-light mark, then the level, which opens it (the level was written twice, as the link and again beside its mark)
    const verdict = (n, level, item) => (level ? `<span class="rob-verdict">${verdictMark(level)}${linkTo(n, 'rob', level, 'appraisal', item)}</span>` : judged(''));
    return `<p class="meta">${esc(r.tool)}</p><dl class="props">${r.overall ? `<dt>Overall</dt><dd>${verdict('o', r.overall, '')}</dd>` : ''}${
      r.rows.map((d, i) => `<dt title="${esc(d.label)}">${esc(d.label)}</dt><dd>${verdict(i, d.level, d.id)}</dd>`).join('')}</dl>`;
  }
  if (id === 'files') {
    const f = studyFiles(st, p), name = rel => String(rel || '').split('/').pop();
    return `<dl class="props">${hasDoc ? `<dt>PDF</dt><dd>${esc(name(f.own.rel) || 'Attached')}</dd>` : ''}${
      f.companions.map((c, i) => `<dt>Companion</dt><dd>${uiLink({ id: `study-companion-${i}`, label: c.label, attrs: { 'data-study-peek': c.id } })}${c.pdf ? ` <span class="meta">${esc(name(c.rel) || 'PDF attached')}</span>` : ' <span class="meta">No PDF</span>'}</dd>`).join('')}</dl>`;
  }
  if (id === 'patients') {
    const pts = studyPatients(st, p);
    if (!pts?.rows.length) return '<p class="meta">None recorded</p>';
    // each patient opens Patient data at its row; a patient reported in several papers names the others
    return `<dl class="props study-patients">${pts.rows.map((r, i) => `<dt>${uiLink({ id: `study-patient-${i}`, label: r.name, attrs: { 'data-study-patient': r.id } })}</dt><dd>${
      esc(r.values.join(', ') || 'No values')}${r.also.length ? `<span class="meta study-patient-also">Also in ${esc(r.also.join(', '))}</span>` : ''}</dd>`).join('')}</dl>`;
  }
  const u = studyUses(st, p);
  const analyses = u.analyses.length ? u.analyses.map((a, i) => `<dt>${i ? '' : 'Analyses'}</dt><dd>${linkTo(i, 'use', a.name, 'analysis', a.item)}</dd>`).join('') : `<dt>Analyses</dt><dd class="meta">${u.of ? `Not in any of ${plural(u.of, 'analysis', 'analyses')}` : 'None run'}</dd>`;
  const outputs = u.outputs.length ? u.outputs.map((o, i) => `<dt>${i ? '' : 'Tables and figures'}</dt><dd>${linkTo(i, 'output', o.title, 'outputs', o.id)}</dd>`).join('') : '<dt>Tables and figures</dt><dd class="meta">None draw on it</dd>';
  return `<dl class="props">${analyses}${outputs}</dl>`;
}

/**
 * A study as a section of the inspector's Details, drawing its own head. `closable`: it was opened from a table or figure (a peek), so its
 * More can close it; the shell wires `[data-peek-close]`.
 */
// files whose download attributes were read this session: one look each, whatever it found
const looked = new Set();

export function studySection(p, ctx, hasDoc = Boolean(p.pdf || p.pdfRel || p.pdfRetrieval?.status === 'preview'), { closable = false } = {}) {
  const st = get();
  const paragraphs = abstractParts(p.abstract);
  const referenceNumber = journalContext(st).citationStyle === 'numbered'
    ? numbering(st.manuscript?.blocks || [], (packageCites.module()?.withPackage || ((x, b, d) => d))(st, st.manuscript?.blocks || [], st.manuscript || {})).get(p.key) : null;
  if (st.package?.parts?.length && !packageCites.ready()) packageCites.ensure().catch(() => {});
  // The reference's own identifiers; where it stands in the review is "In this review".
  const facts = [
    ...(referenceNumber ? [['Reference number', String(referenceNumber)]] : []),
    ['Language', nonEnglishLanguage(p.language)], ['Source', p.source], ['DOI', p.doi], ['PMID', p.pmid],
  ].filter(([, v]) => v);
  const title = p.label || 'Study';
  // The inspector's three parts (Component review 2026-10-21, item 20, after Graphite's and Time2book's drawers): a head with the study's
  // name and its More, sections on hairlines, and a foot held at the pane's bottom with Close (a study opened from a table) and one primary.
  // Open PDF sits in the head, beside the study's name (5 Dec 2026, Başar: a paper with a PDF did not offer it at the top; the foot held at
  // the pane's bottom was out of sight in a long panel). The foot keeps only Close study, for a study opened from a table.
  const head = uiBar({ kind: 'head', label: title, id: 'study-head', cls: 'insp-head', lead: { title, level: 'h3' },
    actions: hasDoc ? [{ id: 'study-open', label: 'Open PDF', icon: 'file-pdf', role: 'primary', attrs: { 'data-open-doc': '' } }] : [],
    overflow: [{ id: 'study-page', label: 'Open study page', attrs: { 'data-study-page-open': '' } }, { id: 'study-edit', label: 'Edit reference', attrs: { 'data-edit-reference': '' } }] });
  const foot = closable ? uiBar({ kind: 'foot', label: `${title} actions`, id: 'study-foot', cls: 'insp-foot', actions: [
    { id: 'study-close', label: 'Close study', role: 'secondary', attrs: { 'data-peek-close': '' } }] }) : '';
  // No document: one quiet line, and Find PDF where the desktop app can look for one. A failed search says so in the same line.
  const canFind = inDesktop() && canRetrievePaper(p), failed = p.pdfRetrieval?.status === 'unavailable';
  const pdfStatus = hasDoc ? '' : `<span data-retrieval-status role="status">${failed ? 'No PDF found' : 'No PDF attached'}</span>${canFind
    ? `, ${uiLink({ id: 'study-find-pdf', label: failed ? 'Find PDF again' : 'Find PDF', attrs: { 'data-retrieve': '' } })}` : ''}`;
  // Each file the record holds, on one quiet line: how and when it was obtained, and when it last changed (lib/file-origin.mjs)
  const held = filesOf(p).filter(f => hasDoc || f.role !== 'article');
  // the supplements its article cites that it does not hold (lib/expected-notice.mjs): one warning, in a slot kept for it
  const expects = isIncluded(st, p.id);
  if (expects && !expectedNotice.ready()) expectedNotice.ensure().catch(() => {});
  const expectedSlot = expects ? `<div data-expected-slot>${expectedNotice.module()?.studyNotice(p) || ''}</div>` : '';
  const refLinks = links(p);
  const html = `<div class="study-details">${head}
    ${publicationHtml(p, refLinks)}
    ${expectedSlot}
    <section class="study-review"><h4>In this review</h4>${reviewHtml(st, p, hasDoc, pdfStatus, held)}</section>
    ${citationsHtml(st, p)}
    ${facts.length ? disclosure({ id: 'study-reference-details', title: 'Reference details', body: `<dl class="props">${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` }) : ''}
    <section class="paper-sheet-abstract"><h4>Abstract</h4>
      ${paragraphs.length ? paragraphs.map(part => `<div class="paper-abstract-part">${part.label ? `<h5>${esc(part.label)}</h5>` : ''}<p>${esc(part.text)}</p></div>`).join('')
        : abstractsLoading() ? '<p class="meta" aria-busy="true">Reading…</p>' : '<p class="meta">Not recorded</p>'}
    </section>${foot}</div>`;
  const wire = (root, viewContext, footer) => {
    const redraw = message => {
      if (!root.isConnected) return;
      const now = (get().papers || []).find(x => x.id === p.id) || p;
      const section = studySection(now, ctx, hasDoc, { closable });
      root.innerHTML = section.html;
      section.wire(root, viewContext, footer);
      if (message) {
        const status = root.querySelector('[data-expected-status]');
        if (status) status.textContent = message;
        (root.querySelector('[data-expected-attach]') || root.querySelector('[data-open-doc]'))?.focus({ preventScroll: true });
      }
    };
    // the patient rows are read with their section, once; the panel is drawn again with them
    if (!sectionLoaded('participants')) need('participants').then(() => { if (sectionLoaded('participants')) redraw(); }).catch(() => {});
    const slot = root.querySelector('[data-expected-slot]');
    if (slot) expectedNotice.ensure().then(m => m.wireNotice(slot, p.id, { get, update, redraw, say: text => ctx.say?.(text) })).catch(() => {});
    // a file in the folder with no source yet: what macOS kept of its download, once (src-tauri where_from.rs)
    const ask = held.filter(wantsDownloadFacts).filter(f => !looked.has(`${p.id}\n${f.path}`));
    if (ask.length && inDesktop()) {
      for (const f of ask) looked.add(`${p.id}\n${f.path}`);
      import('./projects.mjs').then(m => downloadFactsOf(m.activeFolder(), ask.map(f => f.path))).then(found => {
        if (!found.some(Boolean)) return;
        update(s => { const q = s.papers.find(x => x.id === p.id); if (q) found.forEach((facts, i) => { if (facts) addKnown(q, { path: ask[i].path, role: ask[i].role }, facts); }); return s; });
      }).catch(() => {});
    }
    // Older imports may have bytes in IndexedDB without a PDF metadata flag.
    if (!hasDoc) hasDocument(p).then(available => {
      if (!available || !root.isConnected) return;
      const section = studySection(p, ctx, true, { closable }); root.innerHTML = section.html; section.wire(root, viewContext, footer);
    });
    // the parts load when first opened, and only then
    const bindLinks = scope => scope.querySelectorAll('[data-study-view]').forEach(b => b.onclick = () => ctx.openStudyResults(b.dataset.studyView, p.id, b.dataset.studyItem));
    bindLinks(root);
    root.querySelectorAll('details[data-study-part]').forEach(d => {
      const shown = new Map(), body = d.querySelector('[data-study-body]');
      const draw = () => {
        body.innerHTML = partHtml(d.dataset.studyPart, get(), (get().papers || []).find(x => x.id === p.id) || p, shown, hasDoc);
        bindLinks(body);
        body.querySelectorAll('[data-study-patient]').forEach(b => b.onclick = () => ctx.openPatient?.(b.dataset.studyPatient));
        body.querySelectorAll('[data-study-peek]').forEach(b => b.onclick = () => openStudy(ctx, b.dataset.studyPeek));
        body.querySelectorAll('[data-study-more]').forEach(b => b.onclick = () => {
          const last = b.closest('p').previousElementSibling.querySelector('dd:last-child [data-study-view]');
          const nextIndex = Array.from(body.querySelectorAll('[data-study-view]')).indexOf(last) + 1;
          shown.set(b.dataset.studyMore, (shown.get(b.dataset.studyMore) || VALUES_STEP) + VALUES_STEP);
          draw(); body.querySelectorAll('[data-study-view]')[nextIndex]?.focus({ preventScroll: true });
        });
      };
      d.addEventListener('toggle', () => {
        if (!d.open || d.dataset.loaded) return;
        d.dataset.loaded = '1'; body.innerHTML = '<p class="meta" role="status">Reading…</p>';
        // where it is used reads the saved outputs, the change syntheses among them, which the worker makes (usesReady)
        (d.dataset.studyPart === 'uses' ? usesReady(get()).catch(() => {}) : Promise.resolve()).then(() => setTimeout(() => { if (d.isConnected) draw(); }, 0));
      });
    });
    root.querySelectorAll('[data-study-peek]').forEach(b => b.onclick = () => openStudy(ctx, b.dataset.studyPeek));
    root.querySelector('[data-read-refs]')?.addEventListener('click', async e => {
      const b = e.currentTarget, status = root.querySelector('[data-refs-status]');
      b.disabled = true; if (status) status.textContent = 'Reading…';
      try {
        const r = await readReferences(get(), (get().papers || []).find(x => x.id === p.id) || p, { update, onProgress: t => { if (status) status.textContent = t; } });
        redraw();
        if (r.missing) root.querySelector('[data-refs-status]')?.replaceChildren(`${r.missing} not found in OpenAlex`);
      } catch (err) { b.disabled = false; if (status) status.textContent = `Could not read: ${err?.message || err}`; }
    });
    root.querySelector('[data-edit-reference]')?.addEventListener('click', () => editReference(p.id, ctx));
    root.querySelector('[data-study-page-open]')?.addEventListener('click', () => ctx.openStudyResults('library', p.id, 'page'));
    root.querySelector('[data-open-doc]')?.addEventListener('click', () => ctx.openDocument(p.id));
    const actions = root.querySelector('#study-foot');
    if (footer && actions) footer.replaceChildren(actions);
    root.querySelector('[data-retrieve]')?.addEventListener('click', async e => {
      const b = e.currentTarget, label = b.querySelector('.ui-link-label') || b, status = root.querySelector('[data-retrieval-status]');
      b.disabled = true; status.textContent = 'Finding PDF…';
      try { await retrievePaper(p.id); ctx.refreshCounts?.(); ctx.openDocument(p.id); ctx.rerender(); }
      catch (err) {
        const problem = previewProblem(err?.message || err);
        status.textContent = 'No PDF found'; status.title = problem ? `${problem.title}: ${problem.detail}` : '';
        label.textContent = 'Find PDF again'; b.disabled = false;
      }
    });
  };
  return { paperId: p.id, html, wire };
}
