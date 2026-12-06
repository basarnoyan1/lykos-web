// The supplement's own reference list (journals that number the supplement apart from the main text, as IJSS's AMA style does):
// the included studies, numbered as the ID column of the evidence table, written in AMA style from the library's records
// (lib/cite.mjs formatReference). Pure over the project state. A field a record lacks is left out, never guessed.
import { formatReference } from './cite.mjs';
import { cslItem } from './mendeley-cite.mjs';
import { isIdLabel } from './id-column.mjs';
import { lib_review_studies$isIncluded as isIncluded, lib_review_studies$screeningStarted as screeningStarted } from "../boot.mjs";
import { lib_library_records$isRegistryRecord as isRegistryRecord } from "../boot.mjs";
import { trialIdsOf } from './trial-ids.mjs';
import { lib_cells$valueOf as valueOf } from "../boot.mjs";

const str = v => (v == null ? '' : String(v)).trim();
let n = 0;
const bid = () => `sr${(n++).toString(36)}`;

/**
 * Each included study's number: its value in the ID column ("#", "ID", "Study no.": lib/id-column.mjs) of the first table that has one,
 * else its folder number, as a Map from the record. Once screening has started only included records that are not further reports of a trial are numbered
 * (30 Nov 2026: a folder number is the library's, so excluded records carry one too; the Sham review's eight such records were listed).
 */
export function studyNumbers(s) {
  const t = (s.templates || []).find(x => (x.columns || []).some(c => isIdLabel(c.label))), col = t?.columns.find(c => isIdLabel(c.label));
  const started = screeningStarted(s), out = new Map();
  for (const p of s.papers || []) {
    if (started && (!isIncluded(s, p.id) || p.reportOf)) continue;
    const v = col ? valueOf(s, { study: p.id, column: col.id }) : null, raw = str(v ? (v.value ?? v.reported) : '') || str(p.folderNo);
    if (raw !== '' && Number.isFinite(Number(raw))) out.set(p, Number(raw));
  }
  return out;
}
/** The included studies' records, in the order of their numbers (studyNumbers). */
export function studyRecords(s) {
  const no = studyNumbers(s);
  return (s.papers || []).filter(p => no.has(p)).sort((a, b) => no.get(a) - no.get(b));
}

/**
 * The appendix's reference list (30 Nov 2026; the general form of the Sham review's 05-suprefs script, Research_Coverage §10 item 7):
 * every report assessed at full text or waiting to be, numbered once (e1, e2, …) for the manuscript and its appendix. In order: the
 * included studies by their numbers (studyNumbers); included studies without a number, by label; further reports of a trial, by their
 * trial's label, then their own; reports excluded at full text, by the order of the protocol's criteria, then label; reports awaiting
 * classification (left uncertain at full text, sent to full text and not assessed, or uncertain at title and abstract), by label.
 * A register's entry is listed only when it is an included study (`registries: 'apart'`, the default: the appendix lists the others by
 * registration number); `registries: 'in'` lists them all. Returns `[{ e, group, paper, parent? }]`.
 */
export function appendixReferences(s, { registries = 'apart' } = {}) {
  const papers = s.papers || [], byId = new Map(papers.map(p => [p.id, p])), sc = s.screening || {}, ft = s.fulltext || {};
  const no = studyNumbers(s), lab = p => String(p?.label || ''), byLabel = (a, b) => lab(a).localeCompare(lab(b)) || String(a.year ?? '').localeCompare(String(b.year ?? '')) || String(a.title ?? '').localeCompare(String(b.title ?? '')) || String(a.id).localeCompare(String(b.id));
  const keep = p => registries === 'in' || !isRegistryRecord(p);
  const inc = papers.filter(p => isIncluded(s, p.id));
  const g1 = inc.filter(p => no.has(p)).sort((a, b) => no.get(a) - no.get(b));
  const g2 = inc.filter(p => !no.has(p) && !p.reportOf).sort(byLabel);
  const g3 = inc.filter(p => p.reportOf).sort((a, b) => lab(byId.get(a.reportOf)).localeCompare(lab(byId.get(b.reportOf))) || byLabel(a, b));
  const crit = (s.protocol?.criteria || []).filter(c => c.kind === 'exclude').map(c => c.id);
  const rank = p => { const m = /^\s*([A-Za-z]+\d+)\b/.exec(ft[p.id]?.reason || ''); const i = m ? crit.indexOf(m[1]) : -1; return i < 0 ? crit.length : i; };
  const g4 = papers.filter(p => ft[p.id]?.decision === 'exclude' && keep(p)).sort((a, b) => rank(a) - rank(b) || byLabel(a, b));
  const g5 = papers.filter(p => keep(p) && (ft[p.id]?.decision === 'uncertain' || (!ft[p.id]?.decision && ['include', 'uncertain'].includes(sc[p.id]?.decision)))).sort(byLabel);
  return [...g1.map(paper => ({ group: 'included', paper })), ...g2.map(paper => ({ group: 'included, not numbered', paper })),
    ...g3.map(paper => ({ group: 'further report', paper, parent: byId.get(paper.reportOf) || null })), ...g4.map(paper => ({ group: 'excluded', paper })),
    ...g5.map(paper => ({ group: 'awaiting classification', paper }))].map((x, i) => ({ e: i + 1, ...x }));
}
/** One reference as runs, the journal in italics: `{ no, text, runs }`. */
export function studyReference(p, no) {
  const q = { ...p, journal: str(p.journalAbbr) || str(p.journal) };
  const text = formatReference(q, 'ama'), at = q.journal ? text.indexOf(`${q.journal}.`) : -1;
  const runs = at < 0 ? [{ t: text }] : [{ t: text.slice(0, at) }, { t: q.journal, i: true }, { t: text.slice(at + q.journal.length) }];
  return { no, text, runs };
}
/**
 * The list as document blocks: the heading, then the list as Mendeley Cite's bibliography (one paragraph per study, "1. Author AB, ..."),
 * so the add-in takes it over with the table's citations (lib/mendeley-cite.mjs).
 */
export function studyReferenceBlocks(s, { heading = 'Supplementary references', style = 'ama' } = {}) {
  n = 0;
  const no = studyNumbers(s);
  const lines = studyRecords(s).map(p => { const r = studyReference(p, no.get(p)), lead = `${r.no}. `; return { text: lead + r.text, runs: [{ t: lead }, ...r.runs] }; });
  return [{ id: bid(), type: 'h1', text: heading, runs: [{ t: heading, b: true }] },
    { id: bid(), type: 'bib', mendeley: { style }, lines, text: lines.map(l => l.text).join('\n') }];
}

/**
 * A register's entry as a reference: its title, the register and its registration number ("ClinicalTrials.gov identifier: NCT…"), and its
 * year; the sponsor a register names as the record's author is not a person's name, so it is left out (the Sham review's 05-suprefs).
 */
export function registryReferenceRecord(p) {
  if (!isRegistryRecord(p)) return p;
  const id = trialIdsOf({ ...p, doi: '', pmid: '' })[0] || '';
  const reg = /^NCT\d{8}$/i.test(id) ? 'ClinicalTrials.gov' : String(p.database || p.source || p.journal || '').replace(/^https?:.*$/, '').trim() || 'Trial register';
  return { ...p, authors: [], journalAbbr: '', journal: id ? `${reg} identifier: ${id}` : reg, volume: '', issue: '', pages: '' };
}
/** The appendix's reference list as document blocks, numbered e1, e2, … (appendixReferences), in the export's reference style. */
export function appendixReferenceBlocks(s, { heading = 'References', prefix = 'e', style = 'ama', registries = 'apart' } = {}) {
  n = 0;
  const lines = appendixReferences(s, { registries }).map(x => { const r = studyReference(registryReferenceRecord(x.paper), `${prefix}${x.e}`), lead = `${r.no}. `; return { text: lead + r.text, runs: [{ t: lead }, ...r.runs] }; });
  return [{ id: bid(), type: 'h1', text: heading, runs: [{ t: heading, b: true }] },
    { id: bid(), type: 'bib', mendeley: { style }, lines, text: lines.map(l => l.text).join('\n') }];
}

/** A study label with its reference number at the end, as a superscript: "Akgun et al., 2024, Türkiye" -> parts "Akgun et al., 2024, Türkiye", "1", "". */
export function splitAtYear(text, no) { return [String(text ?? ''), String(no), '']; }

/** A study's citation run in a table: its number as a Mendeley Cite citation (superscript), carrying the record as CSL. */
export const studyCiteRun = (p, no, style = 'ama', extra = {}) => ({ cite: [p.key || p.id], citeText: String(no), mendeley: { style, items: [cslItem(p)] }, ...extra });
