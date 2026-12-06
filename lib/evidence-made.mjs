// App-made evidence checks (docs/Evidence_Checks.md, "Entry points", step 7): claims the app itself asks about, computed on demand and never
// stored until the owner answers one. In order: the proof checker's contradictions, values proven only on a reading, the extraction review's
// findings, the extraction adjudication items (a proposal that differs from the accepted value) and patient rows a rule flags. A made check
// whose target already has a stored check (not withdrawn) is left out: the stored one is the question. Pure: the proof checker's state
// (lib/proof-state.mjs, read by the caller) is passed in.
import { lib_cells$addressOf as addressOf, lib_cells$cellsOf as cellsOf, lib_cells$cellAt as cellAt, lib_cells$valueOf as valueOf, lib_cells$patientReports as patientReports } from "../boot.mjs";
import { checksOf, statusOf } from './evidence-checks.mjs';
import { fingerprint } from './fingerprint.mjs';
import { checkPatient, patientRulesOf } from './patient-rules.mjs';
import { adjudicationItems } from './adjudication-queue.mjs';
import { lib_extraction_summary_state$notesFor as notesFor } from "../boot.mjs";

export const MADE_BY = 'app:proof';   // who asks an app-made check (docs/Handover_Patient_Proofs_2026-12-04.md); shown as "the proof checker"
const str = v => (v == null ? '' : String(v));
const clip = (v, n) => str(v).replace(/\s+/g, ' ').trim().slice(0, n);
// the checker's snippets may carry its own ellipses: the words between them are the quote that is looked for on the page
const quoteOf = t => clip(t, 2000).replace(/^[.…\s]+|[.…\s]+$/g, '').split(/\s*…\s*/).sort((a, b) => b.length - a.length)[0] || '';

/** The value key the checker names a column by ("age", "o1_end_mean@arm1") from its column id ("t_x.o1_end_mean@arm1"); lib/proof-state.mjs valueKey. */
const valueKey = columnId => { const [base, arm] = str(columnId).split('@'); return `${base.slice(base.indexOf('.') + 1)}${arm ? `@${arm}` : ''}`; };

/** A column's label from the project's tables, "(arm N)" after an arm's; the column id when no table names it. */
export function columnTitle(s, columnId) {
  const [base, arm] = str(columnId).split('@'), bare = base.slice(base.indexOf('.') + 1);
  let label = '';
  for (const t of s.templates || []) for (const c of t.columns || []) if (!label && (c.id === base || c.id === bare)) label = c.label || c.name || '';
  if (!label) for (const c of s.fields || []) if (!label && (c.id === base || c.id === bare)) label = c.label || c.name || '';
  return `${label || bare}${arm ? ` (${arm.replace(/^arm/, 'arm ')})` : ''}`;
}

const pdfOf = paper => str(paper?.pdfRel || paper?.pdf);
function quotePiece(paper, at, role, note = '') {
  const quote = quoteOf(at?.text), page = Number(at?.page) || 0;
  if (!quote) return null;
  // a passage of another report (a registry record, an appended paper) is not on the record's own PDF: its words are the card
  if (at?.source || !pdfOf(paper) || !page) return { kind: 'text', source: str(at?.source) || 'The checker\'s text', locator: page ? { page } : '', quote, role, ...(note ? { note } : {}) };
  return { kind: 'pdf-quote', source: pdfOf(paper), locator: { page }, quote, role, ...(note ? { note } : {}) };
}
const hashed = p => ({ ...p, hash: fingerprint({ kind: p.kind, source: p.source, locator: p.locator, quote: p.quote, fileHash: '' }) });

/**
 * One made check: the shape the dialog reads (a stored check's), `made: true`, and `ask`, the ask_check that stores it when it is answered.
 * Its id is the one ask_check gives it for `at` (lib/evidence-checks.mjs askCheck), so an answer can name it in the same change file.
 */
function made({ claim, why, item, proposed = null, evidence, priority = 'normal', source }) {
  const pieces = evidence.filter(Boolean).map(hashed);
  const ask = { claim: clip(claim, 600), why: clip(why, 600), target: { item }, ...(proposed ? { proposed } : {}), evidence: pieces.map(({ hash, ...p }) => p), priority };
  return { id: `made-${fingerprint([item, ask.claim, ask.why, proposed?.value || '']).slice(-10)}`, made: true, source, at: '', by: MADE_BY, claim: ask.claim,
    ...(ask.why ? { why: ask.why } : {}), target: { kind: item.slice(0, item.indexOf(':')), item }, ...(proposed ? { proposed } : {}), evidence: pieces, priority, status: 'open', state: 'open', answers: {}, ask };
}

/** The values the checker contradicts or proves only on a reading, from its state: [{ paper, columnId, value, entry }] of the values as they stand. */
function proofRows(s, proof, wanted) {
  const out = [];
  if (!proof?.studies) return out;
  const byKey = new Map();
  for (const r of cellsOf(s)) {
    if (!proof.studies[r.study]) continue;
    const col = addressOf(r).slice(r.study.length + 1);
    byKey.set(`${r.study}\u0000${valueKey(col)}`, { col, v: valueOf(s, r) });
  }
  for (const paper of s.papers || []) {
    // the checker's record of a study (proof.studies[id].values: its own map, not the project's cells)
    const checked = proof.studies[paper.id];
    if (!checked) continue;
    for (const [key, entry] of Object.entries(checked.values || {})) {
      if (!wanted.includes(entry?.status)) continue;
      const cell = byKey.get(`${paper.id}\u0000${key}`);
      if (!cell || str(cell.v?.reported) !== str(entry.value)) continue;   // a value changed since the check is not the checker's to ask about
      out.push({ paper, columnId: cell.col, value: str(entry.value), entry });
    }
  }
  return out;
}
const supportOf = (paper, entry) => {
  for (const c of entry.proof || []) for (const p of c.premises || []) if (p.text) return quotePiece(paper, p, 'supports', 'Where the checker found the value');
  return null;
};
const claimOf = (s, paper, columnId, value) => `${columnTitle(s, columnId)} for ${paper.label || paper.id} is ${value}`;

function fromProof(s, proof) {
  const out = [];
  for (const { paper, columnId, value, entry } of proofRows(s, proof, ['conflict', 'interpretation'])) {
    const conflict = entry.status === 'conflict', level = conflict ? 'conflict' : 'interpretation';
    const finds = (entry.findings || []).filter(f => f.level === level);
    if (!finds.length) continue;
    out.push(made({ claim: claimOf(s, paper, columnId, value), item: `value:${paper.id}:${columnId}`, priority: conflict ? 'high' : 'normal', source: conflict ? 'conflict' : 'reading',
      why: `${conflict ? 'Contradicted by the paper' : 'Proven on a reading'}: ${finds.map(f => f.text).join('; ')}`,
      evidence: [supportOf(paper, entry), ...finds.map(f => quotePiece(paper, f.at, conflict ? 'contradicts' : 'context', f.text))] }));
  }
  return out;
}

// patient cells the checker reads (docs/Handover_Patient_Proofs_2026-12-04.md): state.patients[<participant id>][<column>], the entry shape of
// a study value ({ value, status, findings, proof }); asked only while the cell holds the value the checker read
function fromPatientProof(s, proof) {
  const out = [], rows = proof?.patients, papers = new Map((s.papers || []).map(p => [p.id, p]));
  if (!rows || typeof rows !== 'object') return out;
  for (const row of patientReports(s)) {
    const cells = rows[row?.id], paper = papers.get(row?.study_id);
    if (!cells || !paper || String(row.id).includes(':')) continue;
    for (const [col, entry] of Object.entries(cells)) {
      if (!['conflict', 'interpretation'].includes(entry?.status) || str(row[col]) !== str(entry.value)) continue;
      const conflict = entry.status === 'conflict', finds = (entry.findings || []).filter(f => f.level === entry.status);
      if (!finds.length) continue;
      out.push(made({ claim: `${col} for ${row.label || `patient ${row.id}`} (${paper.label || paper.id}) is ${entry.value}`, item: `patient:${paper.id}:${row.id}:${col}`,
        priority: conflict ? 'high' : 'normal', source: conflict ? 'conflict' : 'reading', why: `${conflict ? 'Contradicted by the paper' : 'Proven on a reading'}: ${finds.map(f => f.text).join('; ')}`,
        evidence: [supportOf(paper, entry), ...finds.map(f => quotePiece(paper, f.at, conflict ? 'contradicts' : 'context', f.text))] }));
    }
  }
  return out;
}

// the extraction review's open findings on a value as it stands (lib/extraction-summary-state.mjs notesFor: open, of this value)
function fromReview(s) {
  const out = [], review = s.extractionSummary?.review || {}, papers = new Map((s.papers || []).map(p => [p.id, p]));
  for (const [cell, notes] of Object.entries(review)) {
    // the cell by its address (lib/cells.mjs cellAt: a study id may hold ':'); the notes' value hash reads the stored names, given here from valueOf
    const r = cellAt(s, cell), paper = r && papers.get(r.study), v = r && valueOf(s, r);
    if (!paper || !v || !Array.isArray(notes)) continue;
    const value = str(v.reported);
    for (const n of notesFor(s.extractionSummary, cell, { availability: v.availability, reported_value: v.reported, normalized_value: v.value })) {
      const other = str(n.value).trim() && str(n.value).trim() !== value ? str(n.value).trim() : '';
      out.push(made({ claim: claimOf(s, paper, addressOf(r).slice(r.study.length + 1), value), item: `value:${cell}`, source: 'review', why: `Review: ${n.text}`,
        ...(other ? { proposed: { value: other, reason: clip(n.text, 600) } } : {}),
        evidence: [n.quote ? quotePiece(paper, { text: n.quote, page: n.page, ...(n.doc && n.doc !== paper.id ? { source: n.doc } : {}) }, other ? 'contradicts' : 'context') : null] }));
    }
  }
  return out;
}

function fromAdjudication(s) {
  const out = [], papers = new Map((s.papers || []).map(p => [p.id, p]));
  for (const it of adjudicationItems(s, 'extraction')) {
    if (!it.accepted || !it.reasons.includes('Proposal differs from accepted value')) continue;
    const i = it.key.indexOf(':'), paper = papers.get(it.key.slice(0, i));
    if (!paper) continue;
    const ev = (it.proposal.evidence || []).find(e => e?.quote);
    out.push(made({ claim: claimOf(s, paper, it.key.slice(i + 1), str(it.accepted.value)), item: `value:${it.key}`, source: 'adjudication',
      why: `A proposal differs from the accepted value${it.proposal.rationale ? `: ${it.proposal.rationale}` : ''}`, proposed: { value: clip(it.proposal.value, 600), ...(it.proposal.rationale ? { reason: clip(it.proposal.rationale, 600) } : {}) },
      evidence: [ev ? quotePiece(paper, { text: ev.quote, page: ev.page }, 'contradicts', 'The proposal\'s source') : null] }));
  }
  return out;
}

function fromPatients(s) {
  const out = [], rules = patientRulesOf(s), papers = new Map((s.papers || []).map(p => [p.id, p]));
  for (const row of patientReports(s)) {
    const paper = papers.get(row?.study_id);
    if (!paper || !row.id || String(row.id).includes(':')) continue;
    for (const f of checkPatient(row, rules)) {
      const col = f.columns?.[0];
      if (!col) continue;
      out.push(made({ claim: `${f.rule} for ${row.label || `patient ${row.id}`} (${paper.label || paper.id}): ${col} is ${str(row[col]) || 'empty'}`,
        item: `patient:${paper.id}:${row.id}:${col}`, source: 'patients', why: f.message, evidence: [] }));
    }
  }
  return out;
}

/** The filter's sources, in the order the queue lists them. */
export const MADE_SOURCES = Object.freeze([['conflict', 'Contradicted by the paper'], ['reading', 'Proven on a reading'], ['review', 'Extraction review'], ['adjudication', 'Proposal differs'], ['patients', 'Patient rules']]);

/**
 * The app's checks now: made from the record and the checker's state, without those whose target has a stored check (not withdrawn), one per
 * target and claim. `proof`: the checker's state (lib/proof-state.mjs proofState), or null.
 */
export function madeChecks(s, { proof = null } = {}) {
  const asked = new Set();
  for (const c of checksOf(s)) if (statusOf(s, c) !== 'withdrawn') asked.add(c.target?.item);
  const seen = new Set(), out = [];
  for (const c of [...fromProof(s, proof), ...fromPatientProof(s, proof), ...fromReview(s), ...fromAdjudication(s), ...fromPatients(s)]) {
    if (asked.has(c.target.item) || seen.has(c.id)) continue;
    seen.add(c.id); out.push(c);
  }
  return out;
}
