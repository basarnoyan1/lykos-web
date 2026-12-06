import { lib_cells$patientReports as patientReports, lib_cells$columnsOf as columnsOf, lib_cells$reportedCellsOfRow as reportedCellsOfRow, lib_cells$PATIENT_META as PATIENT_META } from "../boot.mjs";
// The proof checker's verdict on patient-level cells (4 Dec 2026, docs/Handover_Patient_Proofs_2026-12-04.md): each filled cell of
// Patient data with its evidence (participants[].evidence[column]) is checked by tools/lykos-proof.mjs through the same kernel as the
// study table, and kept in `.lykos/proofs/state.json.gz` under `patients` beside `studies`. A cell's status is the machine's reading of
// the paper; "Checked by a person" (the row's checkedBy) and an evidence check's answer stay the person's and are shown apart from it.
// Pure: the checker passes the kernel in, the app reads the state.

/** The statuses a patient cell can have, best first, each with its mark (a text form), icon (lib/icons.mjs, drawn on Patient data) and label (shown in a tooltip, a total, a filter). */
export const CELL_STATUS = Object.freeze({
  proven: { mark: '✓', icon: 'check', label: 'Proven' },
  quoted: { mark: '“', icon: 'quote-mark', label: 'Quote found' },
  decision: { mark: '◇', icon: 'diamond', label: 'Judgment or decision' },
  absent: { mark: '–', icon: 'minus', label: 'Not reported' },
  unproven: { mark: '?', icon: 'question', label: 'Not proven' },
  conflict: { mark: '≠', icon: 'not-equal', label: 'The paper gives another value' },
  error: { mark: '!', icon: 'warn', label: 'In error' },
  changed: { mark: '•', icon: 'dot', label: 'Changed since the check' },
  own: { mark: '', label: "Authors' own case" },
  none: { mark: '', label: 'Not checked' },
});
export const CELL_ORDER = Object.freeze(['proven', 'quoted', 'decision', 'absent', 'unproven', 'conflict', 'error', 'changed', 'own', 'none']);

const str = v => (v == null ? '' : String(v));
const filled = v => str(v).trim() !== '';
export const entriesOf = ev => (Array.isArray(ev) ? ev : ev ? [ev] : []).filter(e => e && typeof e === 'object');
const NR = /^(?:nr|not reported|none reported|n\/a|na|unknown)$/i;

/**
 * What the kernel is given for a cell from its evidence entries: { field, quote, kind } with kind
 * 'quote' (a quote alone: the value read from it), 'coded' (a category coded by a rule from the paper's words, with or without the quote),
 * 'decision' (a recorded decision without a quote: not reported, a table read from the page image) or '' (no evidence).
 * An entry's own `proof` words are never read: they say what its writer did, not what the checker found.
 */
export function cellEvidence(entries, value, quoteIndex = 0) {
  const v = str(value), quoted = entries.filter(e => filled(e.quote));
  const e = quoted[quoteIndex] || (quoteIndex ? null : entries[0]);
  if (!e) return { field: null, quote: '', kind: '' };
  const why = str(e.note || e.wording || '').slice(0, 300), rule = str(e.rule).slice(0, 300);
  if (filled(e.quote) && !filled(e.rule) && !e.decision) return { field: { verdict: 'agree', recorded: v, quote: str(e.quote) }, quote: str(e.quote), kind: 'quote' };
  if (filled(e.quote)) return { field: { verdict: 'agree', recorded: v, quote: str(e.quote), settled: { decision: NR.test(v.trim()) ? 'not-in-paper' : 'kept', quote: str(e.quote), rule, why } }, quote: str(e.quote), kind: 'coded' };
  if (e.decision || filled(e.note)) {
    const absent = NR.test(v.trim()) || /\bnot reported\b/i.test(`${e.decision === true ? '' : str(e.decision)} ${why}`);
    return { field: { verdict: 'agree', recorded: v, settled: { decision: absent ? 'not-in-paper' : 'kept', rule, why } }, quote: '', kind: 'decision' };
  }
  if (filled(e.rule)) return { field: { verdict: 'agree', recorded: v, settled: { decision: NR.test(v.trim()) ? 'not-in-paper' : 'kept', rule, why } }, quote: '', kind: 'coded' };
  return { field: null, quote: '', kind: '' };
}

/**
 * A cell's stored status from the kernel's result (`out`, or null for a text cell checked by its quote alone) and where its quote stands:
 * `located` the quote is in the paper word for word, `own` in the study's own words (not references, comments or another article),
 * `holds` the quote holds the cell's number, or the cell has none, or the quote has none (a count read from words: "a gross total resection"
 * for one operation); a quote with other numbers than the cell's is not proven.
 */
export function cellStatus(out, { kind, located = false, own = false, holds = false, text = false, words = false, read = false }) {
  if (!kind) return 'none';
  // a cell of words read from its quote (a wording, a symptom list) is the paper's own words when the quote is found in them
  if (text && kind === 'quote') return located && own ? 'quoted' : 'error';
  if (!out) return 'decision';
  const s = out.status;
  // (a category whose quote is found is proven only as far as the quote goes: the reading of the words as the category is the reviewer's,
  // so it is "Quote found"; "Proven" is a number or value the kernel tied in the paper)
  if (s === 'proven') return out.basis === 'quoted' ? 'quoted' : 'proven';
  if (s === 'interpretation') return 'quoted';
  if (s === 'axiom') return out.basis === 'absence' ? 'absent' : 'decision';
  // a count read from words ("underwent craniotomy with subtotal resection" for one operation; `words`: the quote holds no number) stands on
  // its quote: where else the paper prints the bare number is not its evidence (5 Dec 2026, Al-Zubidi 2014's one operation was "in error"
  // because a "1" of the paper is in a passage about another study)
  if (s === 'error' && words && kind === 'quote' && located && own) return 'quoted';
  // a reading the checker itself accepts from a quote found in the study's own words (`read`, tools/lykos-proof.mjs): a yes/no category,
  // a derivation from the quote's own numbers, a count of operations read from words; the kernel's tie of a number to its measure is
  // then no evidence either way (5 Dec 2026: 72 Progression cells "not proven" for a 0 the paper never prints)
  if ((s === 'unproven' || s === 'error') && read && kind === 'quote' && located && own) return 'quoted';
  if (s === 'error' || s === 'conflict') return s;
  // not proven: a quote the paper prints word for word in its own words, holding the number, is found, though the kernel cannot tie it
  // to its measure (a per-patient age or time in a passage about the patient)
  // (a cell coded by a recorded rule or judgement, "no prior surgery + one resection = 1", rests on that record: a judgement, not a proof)
  if (kind === 'coded' || kind === 'decision') return 'decision';
  return kind === 'quote' && located && own && holds ? 'quoted' : 'unproven';
}

/** The first finding worth showing beside a status, in a few words: '' when none. */
export function cellWhy(out, status) {
  // (an error the quote overrides, a count read from words, says nothing of the cell)
  if (!out || status === 'proven' || (status === 'quoted' && out.status === 'error')) return '';
  const f = (out.findings || []).find(x => x.level === out.status) || (out.findings || []).find(x => x.level !== 'warn');
  return str(f?.text).slice(0, 160);
}

/** A cell's status now: the checker's entry when it is of this value, 'changed' when the value moved since, 'own' for a case with no paper. */
export function patientCellProof(state, row, column) {
  const v = str(row?.[column]);
  if (!filled(v)) return null;
  const st = state?.patients?.[row?.id];
  const e = st?.values?.[column];
  if (!e) return st?.own ? { key: 'own', ...CELL_STATUS.own } : { key: 'none', ...CELL_STATUS.none };
  const key = str(e.value) === v ? e.status : 'changed';
  return { key, ...CELL_STATUS[key], why: key === e.status ? str(e.why) : '', page: e.page || 0 };
}

/**
 * Totals over the patient table: { cells, checked, byStatus: { proven, … }, studies: Map(study id → { cells, byStatus }) } for the rows
 * given (participants), counting every filled cell of the columns given (all of a row's own keys when none) as its status now. Null when
 * the state holds no patient check.
 */
/** The patient columns whose values the checker reads: every declared column but a row's name, year and case number (cells.mjs PATIENT_META). */
export const checkedColumns = s => columnsOf(s, 'patients').map(c => c.id).filter(id => !PATIENT_META.has(id));

/** patientProofTotals over a project's report rows and declared columns (read through lib/cells.mjs, no evidence needed); null without rows.
 * `opts.collect` is passed on: the cells of those statuses, from the same count. */
export function projectPatientProofTotals(state, s, opts = {}) {
  // a row's own name, year and case number are not values of the paper to check: counted, they made 324 of the glioma review's 962
  // "not checked" (5 Dec 2026); Patient data's own cell count leaves them out too
  const columns = checkedColumns(s), more = new Set(columns);
  // the paper's wording kept as reported text in a coded cell's proof counts as the wording cell it was (tools/lykos-proof.mjs checks it so)
  const rows = patientReports(s).map(r => {
    const rep = reportedCellsOfRow(s, r);
    if (!rep) return r;
    const out = { ...r };
    for (const [col, e] of Object.entries(rep)) { out[col] = e.text; more.add(col); }
    return out;
  });
  return rows.length ? patientProofTotals(state, rows, [...more], opts) : null;
}

// `collect` (a status or a list of them): the cells counted under those statuses, as `items` [{ row, study, column, value, status, why, page }]
// in table order, so a list opened from a count holds exactly the cells counted (5 Dec 2026, "it is hard to find which ones had the errors")
export function patientProofTotals(state, rows, columns = null, { meta = new Set(), collect = null } = {}) {
  if (!state?.patients) return null;
  const out = { cells: 0, checked: 0, byStatus: Object.fromEntries(CELL_ORDER.map(k => [k, 0])), studies: new Map() };
  const want = collect == null ? null : new Set([collect].flat());
  if (want) out.items = [];
  for (const r of rows || []) {
    const cols = columns || Object.keys(r).filter(k => !meta.has(k) && k !== 'evidence' && k !== 'id' && k !== 'study_id' && k !== 'src' && k !== 'label');
    const sid = str(r.study_id);
    const per = out.studies.get(sid) || { cells: 0, byStatus: {} };
    // patientCellProof's key without its object: this runs over every cell of the table (8,061 on a pooled review of 109 patients)
    const pst = state.patients[r.id], vals = pst?.values;
    for (const c of cols) {
      const v = r[c];
      if (v == null || (typeof v === 'string' ? !v.trim() : !String(v).trim())) continue;
      const e = vals?.[c];
      const key = !e ? (pst?.own ? 'own' : 'none') : str(e.value) === str(v) ? e.status : 'changed';
      out.cells++; per.cells++;
      if (key !== 'none' && key !== 'own') out.checked++;
      out.byStatus[key]++; per.byStatus[key] = (per.byStatus[key] || 0) + 1;
      if (want?.has(key)) out.items.push({ row: str(r.id), study: sid, column: c, value: str(v), status: key, why: key === e?.status ? str(e?.why) : '', page: e?.page || 0 });
    }
    out.studies.set(sid, per);
  }
  return out;
}

/** A short line of totals ("1,520 proven, 210 quote found, 12 not proven"), statuses with a count only, the open ones named. */
export function totalsLine(t, { keys = ['proven', 'quoted', 'decision', 'absent', 'unproven', 'conflict', 'error', 'changed', 'none'] } = {}) {
  if (!t) return '';
  const fmt = n => n.toLocaleString('en-US');
  return keys.filter(k => t.byStatus[k]).map(k => `${fmt(t.byStatus[k])} ${CELL_STATUS[k].label.toLowerCase()}`).join(', ');
}

/** The open statuses, worst first: what an evidence check from the proof checker asks a person about (docs/Evidence_Checks.md, step 7). */
export const OPEN_ORDER = Object.freeze(['conflict', 'error', 'changed', 'unproven']);

/**
 * The patient cells the proof checker left open, worst first: [{ item: 'patient:<record>:<row>:<column>', record, row, column, value, status,
 * label, why, page }], the evidence checks' own target form (lib/evidence-checks.mjs patientItem), for the "From the proof checker" list.
 * A row of no study (the authors' own case) has no paper to check against and is left out.
 */
export function patientOpenCells(state, rows, columns = null) {
  if (!state?.patients) return [];
  const out = [];
  for (const r of rows || []) {
    const sid = str(r?.study_id), vals = state.patients[r?.id]?.values;
    if (!sid || !r?.id || !vals) continue;
    for (const c of columns || Object.keys(vals)) {
      const p = patientCellProof(state, r, c);
      if (!p || !OPEN_ORDER.includes(p.key)) continue;
      out.push({ item: `patient:${sid}:${r.id}:${c}`, record: sid, row: r.id, column: c, value: str(r[c]), status: p.key, label: p.label, why: p.why || '', page: p.page || 0 });
    }
  }
  return out.sort((a, b) => OPEN_ORDER.indexOf(a.status) - OPEN_ORDER.indexOf(b.status));
}
