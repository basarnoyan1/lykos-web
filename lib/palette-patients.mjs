// Patients in the command palette (the sidebar's Search): a patient row is found by its study (label, title, first author, year), its
// case label and number, and its row id; a patient reported in several papers (a case of two or more reports, lib/patient-cases.mjs) is
// one entry, found by any of its papers. Read through the data module (lib/cells.mjs patientReports), never the stored section.
// The index is built once per project state (a WeakMap on the state object), so a keystroke is one pass of `includes` over short strings,
// not a read of every row's cells; the palette ranks the few found (lib/search-ranking.mjs).
import { lib_cells$patientReports as patientReports } from "../boot.mjs";
import { lib_patient_cases$casesOf as casesOf } from "../boot.mjs";
import { recordsById } from './record-index.mjs';
import { lib_search_ranking$foldSearch as foldSearch } from "../boot.mjs";
import { ownCaseTest, OUR_CASE } from './own-cases.mjs';

const caseNo = p => foldSearch(p?.case_no ?? '').trim();
const built = new WeakMap();   // project state -> [{ id, label, meta, keys, hay }]

const studyName = r => String(r?.label || r?.title || r?.id || '');
/** How a report is named: its own label, else its study and case number ("Kobayashi 2013, case 2"), as Patient data names it. */
export function reportName(p, byId) {
  const r = byId.get(p.study_id);
  return String(p.label || (r ? `${studyName(r)}${p.case_no ? `, case ${p.case_no}` : ''}` : '') || p.study_id || p.id);
}
function rowKeys(p, byId) {
  const r = byId.get(p.study_id) || {};
  return [reportName(p, byId), studyName(r), r.title, r.year, (r.authors || [])[0], p.case_no != null && p.case_no !== '' ? `case ${p.case_no}` : '', p.id]
    .filter((x, i, a) => x != null && x !== '' && a.indexOf(x) === i).join(' ');
}

/** The palette's patient entries of a project state, one per person: { id (the row Patient data shows), label, meta, keys }. */
export function patientIndex(s) {
  if (!s || typeof s !== 'object') return [];
  let out = built.get(s);
  if (out) return out;
  const rows = patientReports(s), byId = recordsById(s), inCase = new Map(), own = ownCaseTest(s);
  for (const c of casesOf(s)) for (const m of c.members) inCase.set(String(m.id), c);
  const done = new Set();
  out = [];
  for (const p of rows) {
    if (!p) continue;
    const c = inCase.get(String(p.id));
    if (c) {
      if (done.has(c.id)) continue;
      done.add(c.id);
      const src = c.source, others = c.members.filter(m => m !== src).map(m => reportName(m, byId));
      const label = c.label || reportName(src, byId), keys = [label, ...c.members.map(m => rowKeys(m, byId))].join(' ');
      out.push({ id: String(src.id), label, meta: `Also ${others.join(', ')}`, keys, hay: foldSearch(keys), cases: c.members.map(caseNo) });
    } else {
      // an own case (lib/own-cases.mjs) says so where a paper's patient names its paper, and is found by the words too
      const mine = own(p), keys = `${rowKeys(p, byId)}${mine ? ` ${OUR_CASE}` : ''}`, r = byId.get(p.study_id);
      out.push({ id: String(p.id), label: reportName(p, byId), meta: mine ? OUR_CASE : p.label && r && !String(p.label).includes(studyName(r)) ? studyName(r) : '', keys, hay: foldSearch(keys), cases: [caseNo(p)] });
    }
  }
  built.set(s, out);
  return out;
}

/**
 * The entries whose text holds every word of `q` (folded), at most `limit`; none for a query shorter than two letters. "case 2" in the
 * query asks for that case number exactly, so "kobayashi case 2" is not also every Kobayashi 2013 patient (2013 holds a 2).
 */
export function findPatients(s, q, { limit = 20 } = {}) {
  let text = foldSearch(q).trim(), want = null;
  text = text.replace(/\bcase\s*(?:no\.?\s*)?([0-9a-z]+)\b/, (_, n) => { want = n; return ' '; });
  const terms = text.split(/\s+/).filter(Boolean);
  if (want == null && (!terms.length || terms.join('').length < 2)) return [];
  // a word typed twice must be there twice ("garcia garcia" is Garcia-Garcia, not every García)
  const need = new Map(); for (const t of terms) need.set(t, (need.get(t) || 0) + 1);
  const holds = hay => { for (const [t, n] of need) if (hay.split(t).length - 1 < n) return false; return true; };
  const out = [];
  for (const e of patientIndex(s)) {
    if ((want == null || e.cases.includes(want)) && holds(e.hay)) { out.push(e); if (out.length >= limit) break; }
  }
  return out;
}
