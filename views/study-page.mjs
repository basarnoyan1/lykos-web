// A study's own page: the complete home of one study (5 Dec 2026, Başar: "full page study page is not well designed, i cannot access the
// details in the details pane and i want more than that"). It holds everything the study's Details (lib/study.mjs) shows, read by the same
// functions so the two cannot drift apart (reviewRows, studyPatients, studyValues, studyRob, studyFiles, studyUses, studyCitations, the
// abstract), and more: the whole author list, the PDF opened beside the page (the shell's reader pane, never a jump to Files), the patients as
// a table, every extracted value with its unit, the proof checker's status and its quote with the page, the risk of bias, the other reports
// of the study and of its patients, and its notes. Every line is a field's name and its stored value; nothing is written in sentences.
// A sub-page of the Library: Back and the study's name in the title bar (views/library.mjs). Read-only: values are edited where they are kept.
import { store$get as get, store$update as update, store$need as need, store$sectionLoaded as sectionLoaded, store$withSections as withSections } from "../boot.mjs";
import { lib_text$esc as esc, lib_text$baseName as baseName } from "../boot.mjs";
import { lib_ui_components$tableRegion as tableRegion, lib_ui_components$cueRegions as cueRegions, lib_ui_components$uiLink as uiLink } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar } from "../boot.mjs";
import { wireTabs } from '../lib/tabs.mjs';
import { lib_icons$icon as icon } from "../boot.mjs";
import { fitSplit } from '../lib/split-fit.mjs';
import { studyLayout } from '../lib/study-layout.mjs';
import { figureStudy } from '../lib/project-figure-data.mjs';
import { abstractParts, journalShort } from '../lib/paper-presentation.mjs';
import { lib_bib_names$authorLine as authorLine, lib_bib_names$authorList as authorList } from "../boot.mjs";
import { verdictMark, verdictTone } from '../lib/appraisal-mark.mjs';
import { loadStudyVisuals } from '../lib/addons.mjs';
import { drawStudyVisuals } from '../lib/study-visuals.mjs';
import { reviewRows, studyPatients, citationsHtml } from '../lib/study.mjs';
import { studyValues, studyRob, studyFiles, studyUses, usesReady } from '../lib/study-hub.mjs';
import { readReferences } from '../lib/study-citations.mjs';
import { notesOf } from '../lib/record-index.mjs';
import { filesOf, provenanceLine } from '../lib/file-origin.mjs';
import { lib_cells$proofOf as proofOf, lib_cells$loadProofs as loadProofs, lib_cells$columnsOf as columnsOf } from "../boot.mjs";
import { lookAlikesOf } from '../lib/patient-lookalikes.mjs';
import { lib_patient_cases$rowsOf as rowsOf } from "../boot.mjs";
import { proofState, cellProof, valueKey } from '../lib/proof-state.mjs';
import { lib_evidence$evidenceLabel as evidenceLabel } from "../boot.mjs";
import { nonEnglishLanguage } from '../lib/languages.mjs';
import { lib_dates$plural as plural, lib_dates$day as day } from "../boot.mjs";
import { pageFrame } from './library-pages.mjs';
import { checksOf, recordCheck, removeCheck, personNamed } from '../lib/person-checks.mjs';
import { lib_model_settings$settings as settings } from "../boot.mjs";

export { studyFields } from '../lib/study-visuals.mjs';

// The parts of the page that the study's Details also has, by the heading each carries here (app/test/study-page.test.mjs holds the
// Details' parts to this list: a part added there and not here fails the test).
export const PAGE_PARTS = ['Reference', 'In this review', 'Patients', 'Extracted values', 'Risk of bias', 'Files', 'Where it is used', 'Citations in this review', 'Abstract'];

const table = (label, head, rows, sticky = false) => tableRegion({ label, sticky, html: `<table class="sp-table"><thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>` });
const pairs = rows => `<dl class="sp-pairs">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const link = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;
const verdict = level => (level ? `<span class="rob-verdict">${verdictMark(level)}<span class="rob-final" data-tone="${verdictTone(level) || 'empty'}">${esc(level)}</span></span>` : '<span class="meta">Not judged</span>');
const section = (id, title, body, count = '', quiet = false) => `<section class="sp-part" id="sp-${id}" aria-labelledby="sp-${id}-h"><h3 id="sp-${id}-h"${quiet ? ' class="visually-hidden"' : ''}>${esc(title)}${count !== '' ? `<span class="meta"> ${esc(String(count))}</span>` : ''}</h3>${body}</section>`;
const hasDocOf = p => Boolean(p.pdf || p.pdfRel || p.pdfRetrieval?.status === 'preview');
/** A patient named as the tables name one: "Brat 1998 - case 2" (5 Dec 2026, Başar: a hyphen, no middle dot). */
const patientName = (p, r) => (/^Case /.test(r.name) ? `${p.label || 'Study'} - ${r.name.charAt(0).toLowerCase()}${r.name.slice(1)}` : r.name);

/** The value with its column's unit: "3 months", "1 patients" reads "1 patient", a calendar year ("year") stays "2003". */
export function withUnit(text, unit) {
  const t = String(text ?? '').trim();
  if (!t || !unit || !/^-?\d+(\.\d+)?$/.test(t)) return t;
  if (/^(calendar )?year$/i.test(unit.trim())) return t;   // a calendar year reads "2003", not "2003 year"; a duration's unit is "years"
  const u = Number(t) === 1 && /s$/.test(unit) ? unit.slice(0, -1) : unit;
  return `${t} ${u}`;
}

/** The quotes a value rests on: its stored evidence first, else the checker's quoted premises. [{ quote, page, label, doc, rects, kind }] */
function sourcesOf(st, p, r, entry) {
  let ev = [];
  try { ev = (r.ref && proofOf(st, r.ref)?.evidence) || []; } catch { ev = []; }
  // a quote of the PDF ('pdf-quote', 'text') names its page; any other source as the extraction details name it
  const place = e => (e.kind === 'abstract' || (e.kind === 'text' && Number(e.page) === 0) ? 'Abstract' : Number(e.page) > 0 && /quote|text/.test(e.kind || 'text') ? `p. ${e.page}` : evidenceLabel(e));
  const own = ev.filter(e => e && (e.quote || Number(e.page) > 0)).map(e => ({ quote: String(e.quote || '').trim(), page: Number(e.page) || 0, label: place(e), doc: e.doc_id || p.id, rects: e.rects || [], kind: e.kind === 'abstract' ? 'abstract' : 'text' }));
  if (own.length) return own;
  const seen = new Set(), out = [];
  for (const c of entry?.proof || []) for (const q of c.ok ? c.premises || [] : []) {
    if (!['quote', 'source'].includes(q.kind) || !q.text || seen.has(q.text)) continue;
    seen.add(q.text);
    out.push({ quote: String(q.text).trim(), page: Number(q.page) || 0, label: q.page ? `p. ${q.page}` : q.source || 'Source', doc: p.id, rects: [], kind: 'text' });
  }
  return out;
}

// The checker's status as an icon and a short word (lib/proof/reconcile.mjs STATUS keys), the full label and its meaning on hover
const PROOF = { proven: ['check', 'Proven'], interpretation: ['scale', 'On a reading'], axiom: ['diamond', 'Decision'], unproven: ['question', 'Not proven'],
  conflict: ['not-equal', 'Contradicted'], error: ['warn', 'In error'], stale: ['dot', 'Changed'], none: ['minus', 'Not checked'] };
const proofMark = proof => { const [ic, word] = PROOF[proof.key] || PROOF.none;
  return `<span class="sp-proof" data-status="${esc(proof.key)}" title="${esc(`${proof.label}. ${proof.plain}`)}">${icon(ic, { size: 14 })}<span>${esc(word)}</span></span>`; };
// the checker's rule for a proven claim, as a fixed word (lib/proof: quote, source, axiom, table-geometry, derivation, converted, rounded)
const RULE = { quote: 'Quote in the paper', source: 'Number in the text', axiom: 'Decision', 'table-geometry': 'Read from a table', derivation: 'Derived from other values',
  converted: 'Unit converted', rounded: 'Rounded' };
const ORDER = ['error', 'conflict', 'unproven', 'stale', 'none', 'axiom', 'interpretation', 'proven'];

// The value picked on the page (its proof shows in the right pane): { study, key }, null when none
let picked = null;
let drawn = { study: null, rows: [], state: null, loaded: false };
/** The study whose value's proof the right pane shows, or null. */
export const proofPicked = () => picked?.study || null;
export function clearProofPick() { picked = null; }

/**
 * Every extracted value of the study by group, one line each: field (with unit), value and the proof checker's mark. The quote, the page
 * and the rule show in the right pane when the line is pressed (v1 plan, "Full study page" and "Proof details in the right pane").
 */
function valuesHtml(st, p, state, loaded) {
  const groups = studyValues(st, p);
  if (!groups.length) return { html: '<p class="meta">No values extracted</p>', count: 0, rows: [], counts: new Map() };
  const all = [], counts = new Map();
  const body = groups.map(g => {
    const rows = g.rows.map(r => {
      const proof = state ? cellProof(state, st, p.id, r.field, r.reported ?? r.text) : null;
      if (proof) counts.set(proof.key, (counts.get(proof.key) || 0) + 1);
      const i = all.push({ ...r, proof }) - 1;
      const on = picked?.study === p.id && picked.key === r.key;
      const mark = proof ? proofMark(proof) : `<span class="sp-proof" data-status="none">${icon('minus', { size: 14 })}<span>${state ? 'Not checked' : 'Reading'}</span></span>`;
      return `<tr class="sp-v" data-sp-value="${i}" tabindex="0" title="Show the proof"${on ? ' aria-selected="true"' : ''}${proof?.key === 'error' || proof?.key === 'conflict' ? ' data-sp-flag' : ''}>`
        + `<th scope="row">${esc(r.label)}</th><td>${esc(withUnit(r.text, r.unit)) || '<span class="meta">Empty</span>'}</td>`
        + `<td>${mark}</td></tr>`;
    }).join('');
    const cols = '<colgroup><col class="sp-c-field"><col class="sp-c-value"><col class="sp-c-proof"></colgroup>';
    return `${groups.length > 1 ? `<h4>${esc(g.group)}</h4>` : ''}${tableRegion({ label: `${g.group} of ${p.label || 'the study'}`, html: `<table class="sp-table sp-values">${cols}<tbody>${rows}</tbody></table>` })}`;
  }).join('');
  // the count line: each status once, with its icon, worst first
  const line = counts.size ? `<p class="sp-counts">${ORDER.filter(k => counts.get(k)).map(k => `<span class="sp-proof" data-status="${k}">${icon(PROOF[k][0], { size: 14 })}<span>${esc(`${PROOF[k][1]} ${counts.get(k)}`)}</span></span>`).join('')}</p>` : '';
  return { html: line + body, count: all.length, rows: all, counts };
}

/** The proof counts as one line of words for "In this review": "8 proven, 2 on a reading, 1 not proven". */
const countsLine = counts => ORDER.slice().reverse().filter(k => counts.get(k)).map(k => `${counts.get(k)} ${PROOF[k][1].toLowerCase()}`).join(', ');

/** The person checks of a value, newest first: [{ by, at }]. */
const checksOfValue = (st, key) => Object.values(checksOf(st, `value:${key}`) || {}).filter(e => e?.verdict === 'agree').sort((a, b) => String(b.at).localeCompare(String(a.at)));

/**
 * The right pane's Proof for the value picked on the study page: field, value, status, rule, source and page, who checked it, the quote and
 * any finding; Mark checked records the viewer's check (lib/person-checks.mjs), Show in PDF opens the PDF beside the pane at the quote.
 * Built from the stored values and the checker's state alone.
 */
export function proofSection(ctx) {
  const st = get(), p = picked && (st.papers || []).find(x => x.id === picked.study);
  const r = p && drawn.study === p.id ? drawn.rows.find(x => x.key === picked.key) : null;
  if (!p || !r) { picked = null; return null; }
  const entry = drawn.state?.studies?.[p.id]?.values?.[valueKey(r.field)];
  const proof = r.proof, fresh = proof && proof.key !== 'stale' ? entry : null;
  const srcs = drawn.loaded ? sourcesOf(st, p, r, fresh) : [];
  const rules = [...new Set((fresh?.proof || []).filter(c => c.ok).map(c => RULE[c.rule]).filter(Boolean))];
  const checks = checksOfValue(st, r.key), me = viewerName(st);
  const mine = me && checks.some(c => c.by === me);
  const rows = [['Field', esc(r.label)], ['Value', `<strong class="sp-anchor">${esc(withUnit(r.text, r.unit)) || 'Empty'}</strong>`],
    ['Status', proof ? proofMark(proof) : `<span class="meta">${drawn.state ? 'Not checked' : 'Reading'}</span>`],
    ...(proof?.basisLabel ? [['Basis', esc(proof.basisLabel)]] : []),
    ...(rules.length ? [['Rule', esc(rules.join(', '))]] : []),
    ['Source', srcs.length ? esc([...new Set(srcs.map(x => (x.label === 'Abstract' ? 'Abstract' : x.page ? `PDF, page ${x.page}` : x.label)))].join(', ')) : '<span class="meta">No quote</span>'],
    ['Checked', checks.length ? esc(checks.map(c => `${c.by}, ${day(c.at)}`).join('; ')) : 'Not yet by a person'],
    ...(proof?.findings?.length ? [['Finding', esc(proof.findings.join('; '))]] : [])];
  const quotes = srcs.filter(x => x.quote).map(x => `<blockquote class="sp-pane-quote">${esc(x.quote)}</blockquote>`).join('');
  const hasDoc = hasDocOf(p);
  const foot = uiBar({ kind: 'foot', label: 'Proof', id: 'sp-proof-actions',
    actions: [mine ? { id: 'sp-proof-uncheck', label: 'Take back my check', icon: 'undo' } : { id: 'sp-proof-check', label: 'Mark checked', icon: 'check', role: 'primary' },
      ...(hasDoc ? [{ id: 'sp-proof-pdf', label: 'Show in PDF', icon: 'file-pdf' }] : [])] });
  return { title: 'Proof', alone: true, recordOf: p.id,
    html: `<dl class="props">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>${quotes}${foot}`,
    wire: panel => {
      const save = fn => { try { update(s => { fn(s); return s; }); } catch (err) { ctx.say?.(err.message); return; } ctx.rerender?.(); ctx.refreshDetails?.(); };
      panel?.querySelector('#sp-proof-check')?.addEventListener('click', () => {
        if (!me) { ctx.say?.('Set your name in Settings, Reviewers, to record a check'); return; }
        save(s => recordCheck(s, { item: `value:${r.key}`, person: me, verdict: 'agree' }));
      });
      panel?.querySelector('#sp-proof-uncheck')?.addEventListener('click', () => save(s => removeCheck(s, { item: `value:${r.key}`, person: me })));
      panel?.querySelector('#sp-proof-pdf')?.addEventListener('click', () => {
        const x = srcs.find(y => y.page || y.quote);
        ctx.openDocument?.(x?.doc || p.id, x ? { page: x.page || undefined, quote: x.quote, kind: x.kind === 'abstract' ? 'abstract' : 'text', rects: x.rects } : null);
      });
    } };
}
/** The person checking, as Screening's checks name them (Settings › Reviewers). */
function viewerName(s) {
  const cfg = settings();
  return personNamed(s, cfg.reviewerName) || personNamed(s, cfg.reviewerInitials) || String(cfg.reviewerName || '').trim();
}

function patientsHtml(st, p) {
  const pts = studyPatients(st, p);
  if (!pts) return '<p class="meta" role="status">Reading</p>';
  if (!pts.rows.length) return '<p class="meta">None recorded</p>';
  const also = pts.rows.some(r => r.also.length);
  const rows = pts.rows.map((r, i) => `<tr><td>${uiLink({ id: `sp-patient-${i}`, label: patientName(p, r), title: 'Open in Patient data', attrs: { 'data-sp-patient': r.id } })}</td>${
    r.cells.map(c => `<td>${esc(c) || '<span class="meta">Empty</span>'}</td>`).join('')}${also ? `<td>${esc(r.also.join(', '))}</td>` : ''}</tr>`);
  return table(`Patients of ${p.label || 'the study'}`, ['Patient', ...pts.columns, ...(also ? ['Also reported in'] : [])], rows);
}

const stageLink = (r, i) => uiLink({ id: `sp-stage-${i}`, label: r.text, attrs: { 'data-study-view': r.key, ...(r.item ? { 'data-study-item': r.item } : {}) } });

function filesHtml(st, p, hasDoc) {
  const f = studyFiles(st, p), name = rel => baseName(String(rel || ''));
  const held = filesOf(p).filter(x => hasDoc || x.role !== 'article');
  const rows = [['PDF', hasDoc ? esc(name(f.own.rel) || 'Attached') : '<span class="meta">No PDF attached</span>'],
    ...f.companions.map((c, i) => ['Other report', `${uiLink({ id: `sp-companion-${i}`, label: c.label, attrs: { 'data-study-peek': c.id } })}${c.pdf ? '' : ' <span class="meta">No PDF</span>'}`])];
  return pairs(rows) + held.map(x => `<p class="meta sp-prov">${esc(provenanceLine(x, day, { role: true }))}</p>`).join('');
}

function usesHtml(st, p) {
  const u = studyUses(st, p);
  const rows = [['Analyses', u.analyses.length ? `<ul class="sp-uses">${u.analyses.map((a, i) => `<li>${uiLink({ id: `sp-use-${i}`, label: a.name, attrs: { 'data-study-view': 'analysis', 'data-study-item': a.item } })}</li>`).join('')}</ul>` : `<span class="meta">${u.of ? `Not in any of ${plural(u.of, 'analysis', 'analyses')}` : 'None run'}</span>`],
    ['Tables and figures', u.outputs.length ? `<ul class="sp-uses">${u.outputs.map((o, i) => `<li>${uiLink({ id: `sp-output-${i}`, label: o.title, attrs: { 'data-study-view': 'outputs', 'data-study-item': o.id } })}</li>`).join('')}</ul>` : '<span class="meta">None draw on it</span>']];
  return pairs(rows);
}

/**
 * The study's patients that look like a patient of another report (lib/patient-lookalikes.mjs, as Patient data's Look-alike patients):
 * [{ id, other, name, otherName, agree, of }], null while the patient rows are not read.
 */
function lookAlikes(st, p) {
  if (!sectionLoaded('participants')) return null;
  const rows = new Map(rowsOf(st).map(r => [String(r?.id), r])), papers = new Map((st.papers || []).map(x => [String(x.id), x]));
  const name = r => `${papers.get(String(r?.study_id))?.label || 'Study'}${r?.case_no != null && r.case_no !== '' ? ` - case ${r.case_no}` : ''}`;
  let pairs = [];
  try { pairs = lookAlikesOf(st, columnsOf(st, 'patients')); } catch { pairs = []; }
  return pairs.map(x => x.rows.map(id => rows.get(String(id)))).map((two, i) => ({ two, pair: pairs[i] }))
    .filter(({ two }) => two.every(Boolean) && two.some(r => String(r.study_id) === String(p.id)))
    .map(({ two, pair }) => { const [mine, other] = String(two[0].study_id) === String(p.id) ? two : [two[1], two[0]];
      return { id: String(mine.id), other: String(other.id), name: name(mine), otherName: name(other), agree: pair.agree.length, of: pair.agree.length + pair.differ.length }; });
}

function samePatientHtml(st, p) {
  const pts = studyPatients(st, p), likes = lookAlikes(st, p);
  if (!pts || !likes) return '<p class="meta" role="status">Reading</p>';
  const joined = pts.rows.filter(r => r.also.length).map(r => [patientName(p, r), esc(`Same patient as in ${r.also.join(', ')}`)]);
  const alike = likes.map((x, i) => [x.name, `${uiLink({ id: `sp-like-${i}`, label: x.otherName, title: 'Open in Patient data', attrs: { 'data-sp-patient': x.other } })} <span class="meta">${esc(`${x.agree} of ${x.of} columns agree`)}</span>`]);
  const companions = studyFiles(st, p).companions.map((c, i) => ['Other report of this study', uiLink({ id: `sp-report-${i}`, label: c.label, attrs: { 'data-study-peek': c.id } })]);
  const all = [...companions, ...joined, ...alike];
  return all.length ? pairs(all) : '<p class="meta">No other reports and no look-alike patients</p>';
}

const WORD = { include: 'Included', exclude: 'Excluded', maybe: 'Uncertain', uncertain: 'Uncertain' };
/** The study's screening decisions as stored: title and abstract, full text, each with its reason, date and note. */
function screeningHtml(st, p) {
  const at = (label, d) => (d?.decision ? [[label, esc(WORD[d.decision] || d.decision)], ...(d.reason ? [['Reason', esc(d.reason)]] : []),
    ...(d.at ? [['Decided', esc(day(d.at))]] : []), ...(d.note ? [['Note', esc(d.note)]] : [])] : [[label, '<span class="meta">Not decided</span>']]);
  return pairs([...at('Title and abstract', st.screening?.[p.id]), ...at('Full text', st.fulltext?.[p.id])])
    + `<p class="sp-go">${uiLink({ id: 'sp-open-screening', label: 'Open in Screening', attrs: { 'data-study-view': 'screening' } })}</p>`;
}
function notesHtml(notes) {
  return notes.length ? pairs(notes.map((n, i) => [day(n.updated || n.at || n.created) || 'Note', uiLink({ id: `sp-note-${i}`, label: n.title || 'Untitled note', attrs: { 'data-study-view': 'notes' } })]))
    : '<p class="meta">No notes</p>';
}

// The page's tabs (v1 plan): one study at two depths, its values first; the tab shown is kept per study while the app is open
const TABS = ['values', 'patients', 'appraisal', 'screening', 'notes'];
const tabOf = new Map();

/** The page's markup for record `p`. */
export function studyPageHtml(p) {
  const s = get(), hasDoc = hasDocOf(p), figure = { ...figureStudy(s, p), label: p.label || p.title || 'Study' }, lay = studyLayout(figure, table);
  const names = authorList(p.authors), authors = names.map(n => authorLine([n])).join(', ');
  // the reference as labeled fields in one row under the authors (v1 plan, "Full study page"), the rest of it beside them
  const vol = p.volume ? `${p.volume}${p.issue ? `(${p.issue})` : ''}` : '';
  const facts = [['Journal', esc(String(p.journal || '').trim() || journalShort(p) || '')], ['Year', esc(String(p.year || ''))], ['Volume', esc(vol)], ['Pages', esc(String(p.pages || ''))],
    ['DOI', p.doi ? link(`https://doi.org/${encodeURI(String(p.doi))}`, p.doi) : ''],
    ['PubMed', p.pmid ? link(`https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(p.pmid)}/`, p.pmid) : '']].filter(([, v]) => v);
  const more = [['Label', esc(p.label || '')], ['Language', esc(nonEnglishLanguage(p.language) || '')], ['Source', esc(p.source || '')]].filter(([, v]) => v);
  const abs = abstractParts(p.abstract);
  const rob = studyRob(s, p);
  const robTable = rob?.rows?.length ? table(`Risk of bias of ${figure.label}`, ['Domain', 'Judgment'], [...rob.rows.map(r => `<tr><td>${esc(r.label)}</td><td>${verdict(r.level)}</td></tr>`),
    ...(rob.overall ? [`<tr><td><strong>Overall</strong></td><td>${verdict(rob.overall)}</td></tr>`] : [])]) : '<p class="meta">Not appraised</p>';
  const stages = reviewRows(s, p).filter(r => r.key !== 'notes');
  const notes = notesOf(s, p.id);
  const pts = studyPatients(s, p);
  const vals = valuesHtml(s, p, null, false);
  if (drawn.study !== p.id) { drawn = { study: p.id, rows: vals.rows, state: null, loaded: false }; if (picked?.study !== p.id) picked = null; }
  // the commands together at the title's end: Open PDF, and the rest in More (Mobbin, Plane and Attio record pages, 5 Dec 2026)
  const head = uiBar({ kind: 'tools', label: `${figure.label} commands`, id: 'sp-tools',
    actions: hasDoc ? [{ id: 'sp-open-pdf', label: 'Open PDF', icon: 'file-pdf', role: 'primary', attrs: { 'data-open-doc': '' } }] : [],
    overflow: [{ id: 'sp-extraction', label: 'Open in Extraction', attrs: { 'data-study-view': 'extraction' } }, { id: 'sp-details', label: 'Show in Details', attrs: { 'data-sp-details': '' } },
      { id: 'sp-edit', label: 'Edit reference', attrs: { 'data-edit-reference': '' } }] });
  const tab = TABS.includes(tabOf.get(p.id)) ? tabOf.get(p.id) : 'values';
  const tabs = uiBar({ kind: 'strip', label: `${figure.label} parts`, id: 'sp-tabbar',
    view: { id: 'sp-tabs', label: 'Study parts', kind: 'tabs', panelId: 'sp-panels', value: tab,
      items: [['values', 'Values', vals.count || null], ['patients', 'Patients', pts?.rows.length || null], ['appraisal', 'Appraisal'], ['screening', 'Screening'], ['notes', 'Notes', notes.length || null]] } });
  const panel = (key, html) => `<div class="sp-panel" data-sp-panel="${key}" role="tabpanel" aria-labelledby="sp-tabs-${key}"${key === tab ? '' : ' hidden'}>${html}</div>`;
  const panels = `<div id="sp-panels">
    ${panel('values', `${section('values', 'Extracted values', `<div data-sp-values>${vals.html}</div>`, vals.count || '', true)}
      ${lay.armTable ? section('arms', 'Arms', lay.armTable) : ''}
      ${lay.outTable ? section('outcomes', 'Outcomes', lay.outTable, lay.outcomes) : ''}
      <div data-study-visuals></div>`)}
    ${panel('patients', `${section('patients', 'Patients', patientsHtml(s, p), pts?.rows.length || '', true)}
      ${section('same', 'Other reports and look-alike patients', '<div data-sp-same>' + samePatientHtml(s, p) + '</div>')}`)}
    ${panel('appraisal', section('rob', `Risk of bias${rob?.tool ? `, ${rob.tool}` : ''}`, robTable))}
    ${panel('screening', section('screening', 'Screening', screeningHtml(s, p), '', true))}
    ${panel('notes', section('notes', 'Notes', notesHtml(notes), notes.length || '', true))}
  </div>`;
  const abstract = abs.length ? `<section class="sp-abs" id="sp-abstract" aria-labelledby="sp-abstract-h"><h3 id="sp-abstract-h" class="meta">Abstract</h3>
    <div class="sp-abstract" data-open="false" id="sp-abstract-text">${abs.map(x => `<p>${x.label ? `<strong>${esc(x.label.charAt(0) + x.label.slice(1).toLowerCase())}</strong> ` : ''}${esc(x.text)}</p>`).join('')}</div>
    ${uiLink({ id: 'sp-abstract-all', label: 'Show all', attrs: { 'aria-expanded': 'false', 'aria-controls': 'sp-abstract-text' } })}</section>`
    : '<section class="sp-abs" id="sp-abstract" data-empty><h3 class="meta">Abstract</h3><p class="meta">Not recorded</p></section>';
  const review = pairs([...stages.map((r, i) => [r.label, stageLink(r, i) + (r.verdict ? ` ${verdict(r.verdict)}` : '')]),
    ['Proof', `<span data-sp-proofline>${vals.count ? '<span class="meta">Reading</span>' : '<span class="meta">No values</span>'}</span>`],
    ...(pts?.rows.length ? [['Patients', uiLink({ id: 'sp-go-patients', label: plural(pts.rows.length, 'patient'), attrs: { 'data-sp-tab': 'patients' } })]] : []),
    ['Notes', notes.length ? uiLink({ id: 'sp-go-notes', label: plural(notes.length, 'note'), attrs: { 'data-sp-tab': 'notes' } }) : '<span class="meta">No notes</span>']]);
  // the record's properties beside the data, as record pages keep them (a column of label and value under small headings)
  const side = `
    ${section('review', 'In this review', review)}
    ${more.length ? section('record', 'Record', pairs(more)) : ''}
    ${section('files', 'Files', filesHtml(s, p, hasDoc))}
    ${section('uses', 'Where it is used', '<div data-sp-uses><p class="meta" role="status">Reading</p></div>')}
    <div data-sp-cites>${citationsHtml(s, p)}</div>`;
  const body = `<article class="study-page" data-study-page="${esc(p.id)}">
    <header class="sp-top">
      <div class="sp-ident">
        <h2 class="sp-title">${esc(p.title || figure.label)}</h2>
        <p class="sp-authors">${esc(authors || 'Authors not recorded')}</p>
      </div>
      ${head}
    </header>
    <section class="sp-ref" id="sp-reference" aria-labelledby="sp-reference-h"><h3 id="sp-reference-h" class="visually-hidden">Reference</h3>
      <dl class="sp-fields">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl></section>
    ${abstract}
    ${tabs}
    <div class="sp-body" data-sp-tab-on="${tab}">
      <div class="sp-main">${panels}</div>
      <aside class="sp-side" aria-label="About ${esc(figure.label)}">${side}</aside>
    </div>
  </article>`;
  return pageFrame({ kind: 'study', title: figure.label, body });
}

/**
 * Wires the page: its links open where each thing is kept (ctx.openStudyResults), the PDF opens beside the page at a value's quote, a patient
 * opens in Patient data. What is read on demand (the patient rows, the proofs, where it is used) is drawn into its place when it arrives.
 */
export function wireStudyPage(root, p, ctx = {}) {
  cueRegions(root);
  const st0 = get(), study = { ...figureStudy(st0, p), label: p.label || p.title || '' };
  const page = root.querySelector('[data-study-page]');
  const alive = () => page?.isConnected;
  const bind = scope => {
    scope.querySelectorAll('[data-study-view]').forEach(b => b.onclick = () => ctx.openStudyResults?.(b.dataset.studyView, p.id, b.dataset.studyItem));
    scope.querySelectorAll('[data-study-peek]').forEach(b => b.onclick = () => ctx.openStudyResults?.('library', b.dataset.studyPeek, 'page'));
    scope.querySelectorAll('[data-sp-patient]').forEach(b => b.onclick = () => ctx.openPatient?.(b.dataset.spPatient));
  };
  bind(root);
  // the tabs show their part without drawing the page again; the one shown is kept for the study
  const show = key => {
    if (!TABS.includes(key)) return;
    tabOf.set(p.id, key);
    root.querySelectorAll('[data-sp-panel]').forEach(x => { x.hidden = x.dataset.spPanel !== key; });
    root.querySelector('.sp-body')?.setAttribute('data-sp-tab-on', key);
    root.querySelectorAll('#sp-tabs [role="tab"]').forEach(t => { const on = t.dataset.tab === key; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; t.classList.toggle('on', on); });
  };
  wireTabs(root, { id: 'sp-tabs', onSelect: show });
  root.querySelectorAll('[data-sp-tab]').forEach(b => b.onclick = () => { show(b.dataset.spTab); root.querySelector('#sp-tabbar')?.scrollIntoView({ block: 'start' }); });
  // the abstract in two lines, whole on Show all
  const absAll = root.querySelector('#sp-abstract-all'), absText = root.querySelector('#sp-abstract-text');
  if (absAll && absText) {
    const fits = () => absText.scrollHeight <= absText.clientHeight + 1 && absText.dataset.open !== 'true';
    requestAnimationFrame(() => { if (fits()) absAll.hidden = true; });
    absAll.onclick = () => { absText.dataset.open = 'true'; absAll.setAttribute('aria-expanded', 'true'); absAll.hidden = true; };
  }
  // the properties beside the data while the page holds both (lib/split-fit.mjs: the PDF opened beside it narrows it), under the data below that
  if (page) fitSplit(page, 760);
  root.querySelector('[data-open-doc]')?.addEventListener('click', () => ctx.openDocument?.(p.id));
  root.querySelector('[data-sp-details]')?.addEventListener('click', () => { picked = null; ctx.showStudy?.(p.id); });
  root.querySelector('[data-edit-reference]')?.addEventListener('click', () => import('../lib/reference-editor.mjs').then(m => m.editReference(p.id, ctx)));
  // the values with their proof marks: the proof store, the study's proofs and the checker's state, then the list again; a line pressed shows
  // its proof (the quote, the page, the rule) in the right pane
  const drawValues = () => {
    if (!alive()) return;
    const st = get(), state = proofState(drawValues);
    const v = valuesHtml(st, p, state, true), host = root.querySelector('[data-sp-values]');
    if (!host) return;
    drawn = { study: p.id, rows: v.rows, state, loaded: true };
    host.innerHTML = v.html; bind(host);
    const line = root.querySelector('[data-sp-proofline]');
    if (line) line.textContent = countsLine(v.counts) || (state ? 'Not checked' : 'No proof run');
    cueRegions(host);
    const pick = tr => {
      const r = v.rows[Number(tr.dataset.spValue)];
      if (!r) return;
      picked = { study: p.id, key: r.key };
      host.querySelectorAll('tr[data-sp-value]').forEach(x => x.toggleAttribute('aria-selected', x === tr));
      ctx.openDetails?.(); ctx.refreshDetails?.();
    };
    host.querySelectorAll('tr[data-sp-value]').forEach(tr => {
      tr.onclick = () => pick(tr);
      tr.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(tr); }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const all = [...host.querySelectorAll('tr[data-sp-value]')], n = all[all.indexOf(tr) + (e.key === 'ArrowDown' ? 1 : -1)]; if (n) { n.focus(); pick(n); } } };
    });
    if (picked?.study === p.id) ctx.refreshDetails?.();
  };
  Promise.resolve(withSections(['cellProofs'], () => null)).then(() => loadProofs(get(), p.id)).then(drawValues, drawValues);
  // the patient rows are read with their section, once; the page is drawn again with them
  if (!sectionLoaded('participants')) need('participants').then(() => { if (alive() && sectionLoaded('participants')) ctx.rerender?.(); }).catch(() => {});
  usesReady(get()).catch(() => {}).then(() => { const host = root.querySelector('[data-sp-uses]'); if (host && alive()) { host.innerHTML = usesHtml(get(), p); bind(host); } });
  // the citation lists; reading the reference lists draws them again
  const cites = () => {
    const host = root.querySelector('[data-sp-cites]');
    if (!host || !alive()) return;
    bind(host);
    host.querySelector('[data-read-refs]')?.addEventListener('click', async e => {
      const b = e.currentTarget, status = host.querySelector('[data-refs-status]');
      b.disabled = true; if (status) status.textContent = 'Reading';
      try { await readReferences(get(), (get().papers || []).find(x => x.id === p.id) || p, { update: (await import('../store.mjs')).update, onProgress: t => { if (status) status.textContent = t; } }); host.innerHTML = citationsHtml(get(), p); cites(); }
      catch (err) { b.disabled = false; if (status) status.textContent = `Could not read: ${err?.message || err}`; }
    });
  };
  cites();
  const slot = root.querySelector('[data-study-visuals]');
  loadStudyVisuals().then(() => drawStudyVisuals(slot, study)).catch(() => {});
}
