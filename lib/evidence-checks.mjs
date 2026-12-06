// Evidence checks (4 Dec 2026, docs/Evidence_Checks.md, plan §5.1a): one queue of claims for the owner to answer. Each check is one
// claim ("Follow-up for Smith 2019 is 12 months") about a target (an extracted value, a screening decision, a study, a patient cell, a
// manuscript sentence or a free claim), with evidence for and against it, and three answers: true, false, more (needs more evidence).
// Agents and the app ask (ask_check, add_check_evidence); only a person answers (answer_check, lib/change-file.mjs PERSON_OPS).
//
//   s.evidenceChecks = { v: 1, items: { [id]: { id, at, by, claim, why, target: { kind, item, value }, proposed?: { value, reason? },
//     options?, evidence: [piece], priority: high | normal, batch?, status: open | answered | waiting | withdrawn, fresh?,
//     answers: { [person]: { at, verdict: true | false | more, value?, note, missing?, task?, version } } } } }
//
// "stale" is never stored: a check whose latest answer's version (the fingerprint of the target's value and the evidence hashes) is not
// the check's version now is stale and back in the queue (statusOf). Reading it costs nothing on save. An answer's follow-on ops
// (answerOps) are change-file ops the answer_check op runs in the same transaction, so one answer is one history entry and one undo.
// Pure: state in, state or facts out; the store, the DOM and the files are not read here.
import { lib_cells$addressOf as addressOf, lib_cells$cellAt as cellAt, lib_cells$cellsByStudy as cellsByStudy, lib_cells$cellsMemoKey as cellsMemoKey, lib_cells$valueOf as valueOf, lib_cells$updatePatients as updatePatients, lib_cells$patientReports as patientReports } from "../boot.mjs";
import { rejectionList } from './assistant-notes.mjs';
import { fingerprint } from './fingerprint.mjs';
import { itemOf as checkItem, recordOf as checkRecord, isScreening, patientParts } from './person-checks.mjs';
import { lib_tasks$makeTask as makeTask } from "../boot.mjs";
import { lib_notifications$notify as notify } from "../boot.mjs";

export const TARGET_KINDS = Object.freeze(['value', 'patient', 'screening', 'study', 'manuscript', 'free']);
export const PIECE_KINDS = Object.freeze(['pdf-quote', 'pdf-box', 'sheet-range', 'record', 'text', 'derivation', 'image']);
export const ROLES = Object.freeze(['supports', 'contradicts', 'context']);
export const VERDICTS = Object.freeze(['true', 'false', 'more']);
export const VERDICT_NAME = Object.freeze({ true: 'True', false: 'False', more: 'Needs more evidence' });
export const MISSING = Object.freeze([['full-text', 'Full text'], ['supplement', 'Supplement'], ['unreadable', 'Unreadable table or figure'], ['authors', 'Ask the authors'], ['other', 'Other']]);
export const PRIORITIES = Object.freeze(['high', 'normal']);
const str = v => (v == null ? '' : String(v));
const clip = (v, n) => str(v).trim().slice(0, n);

/** The kind a target item names: value:…, ta:/ft:…, study:…, patient:<record>:<row>:<column>, manuscript:…, free. */
export function targetKindOf(item) {
  const t = str(item);
  if (t === 'free' || t.startsWith('free:')) return 'free';
  const head = t.slice(0, t.indexOf(':'));
  if (head === 'ta' || head === 'ft') return 'screening';
  if (['value', 'study', 'patient', 'manuscript'].includes(head)) return head;
  return '';
}
/** A patient item's parts: { record, row, column }, or null. */
export function patientItem(item) {
  const t = str(item);
  return t.startsWith('patient:') ? patientParts(t.slice(8)) : null;   // read from the right: a DOI record holds ':' (Raizer 2003's)
}
/** The record (study) a target is about, or ''. */
export function recordOfTarget(target) {
  const item = str(target?.item), kind = targetKindOf(item);
  if (kind === 'patient') return patientItem(item)?.record || '';
  if (kind === 'value' || kind === 'screening' || kind === 'study') return checkItem(item)?.record || '';
  return str(target?.record);
}
// the row of the item's study: a row id is unique within its study only (review of 5 Dec 2026)
const ofItem = p => x => String(x?.id ?? '') === p.row && String(x?.study_id ?? '') === p.record;
const patientRow = (s, p) => patientReports(s, { study: p.record }).find(x => String(x?.id ?? '') === p.row) || null;
const proposalRow = (s, p) => (s.ipdProposals || []).find(x => x?.id === p.row) || null;

/** What the record holds now for a target: a text (the value, the decision, a patient cell), the study's values, or the target's own value. */
export function targetValue(s, target) {
  const item = str(target?.item), kind = targetKindOf(item);
  if (kind === 'value') { const at = cellAt(s, item.slice(6)); return str(at && valueOf(s, at).reported); }
  if (kind === 'screening') { const r = checkRecord(s, item); return r ? (r.decision === 'exclude' ? `exclude: ${r.reason}` : r.decision) : ''; }
  if (kind === 'study') return studyValues(s, checkItem(item)?.record);
  if (kind === 'patient') {
    const p = patientItem(item); if (!p) return '';
    const row = patientRow(s, p);
    return row ? str(row[p.column]) : str(proposalRow(s, p)?.cells?.[p.column]);
  }
  return str(target?.value);
}
// a study's values, memoized per values object: the Overview reads every check's version, and a study item would scan all values each time
const STUDY_MEMO = new WeakMap();
function studyValues(s, record) {
  const vals = cellsMemoKey(s);
  let by = STUDY_MEMO.get(vals);
  if (!by) {
    by = new Map();
    for (const [study, refs] of cellsByStudy(s)) { const o = {}; for (const r of refs) o[addressOf(r)] = str(valueOf(s, r).reported); by.set(study, o); }
    STUDY_MEMO.set(vals, by);
  }
  return by.get(record) || {};
}

/** The version of a check now: the fingerprint of its target's value and its evidence hashes. */
export const versionOf = (s, c) => fingerprint([targetValue(s, c.target), (c.evidence || []).map(e => e.hash)]);

/**
 * A piece of evidence as stored. `verified`: the caller (tools/lykos-apply.mjs, the MCP, the app) read the source and set found and
 * fileHash itself; otherwise those are dropped, so an agent cannot mark its own quote as found.
 */
export function normalizePiece(p, { verified = false } = {}) {
  if (!p || typeof p !== 'object') throw new Error('a piece of evidence is an object');
  const kind = str(p.kind);
  if (!PIECE_KINDS.includes(kind)) throw new Error(`evidence kind is ${PIECE_KINDS.join(', ')}`);
  const role = str(p.role || 'supports');
  if (!ROLES.includes(role)) throw new Error(`evidence role is ${ROLES.join(', ')}`);
  const source = clip(p.source, 400), quote = clip(p.quote, 2000), note = clip(p.note, 600);
  const locator = p.locator && typeof p.locator === 'object' ? JSON.parse(JSON.stringify(p.locator)) : clip(p.locator, 200);
  if (kind === 'pdf-quote' && !quote) throw new Error('a pdf-quote needs its quote');
  if ((kind === 'pdf-quote' || kind === 'pdf-box' || kind === 'sheet-range' || kind === 'image') && !source) throw new Error(`a ${kind} needs its source (the file)`);
  if (kind === 'sheet-range' && !str(locator?.range || locator).trim()) throw new Error('a sheet-range needs its range (locator: { sheet, range: "B4:D9" })');
  if ((kind === 'text' || kind === 'derivation') && !quote && !note) throw new Error(`a ${kind} needs its text (quote) or note`);
  const fileHash = verified && /^[0-9a-f]{16,64}$/.test(str(p.fileHash)) ? str(p.fileHash) : '';
  const out = { kind, source, locator, role, ...(quote ? { quote } : {}), ...(note ? { note } : {}), ...(fileHash ? { fileHash } : {}) };
  if (verified && typeof p.found === 'boolean') out.found = p.found;
  if (verified && p.where && typeof p.where === 'object') out.where = JSON.parse(JSON.stringify(p.where));
  out.hash = fingerprint({ kind, source, locator, quote, fileHash });
  return out;
}

const store = s => (s.evidenceChecks && typeof s.evidenceChecks === 'object' ? s.evidenceChecks : null);
const ensure = st => {
  st.evidenceChecks = { v: 1, items: {}, ...(st.evidenceChecks || {}) };
  st.evidenceChecks.items = { ...(st.evidenceChecks.items || {}) };
  return st.evidenceChecks;
};
export const checksOf = s => Object.values(store(s)?.items || {});
export const checkById = (s, id) => store(s)?.items?.[str(id)] || null;
/** The latest answer of a check: { person, ...answer }, or null. */
export function latestAnswer(c) {
  let best = null;
  for (const [person, a] of Object.entries(c?.answers || {})) if (!best || str(a.at) > str(best.at)) best = { person, ...a };
  return best;
}
/** open | answered | waiting | withdrawn | stale (an answer whose target or evidence has changed since). */
export function statusOf(s, c) {
  if (!c) return '';
  if (c.status === 'withdrawn') return 'withdrawn';
  const a = latestAnswer(c);
  if (a && a.version !== versionOf(s, c)) return 'stale';
  if (c.status === 'waiting' && c.fresh) return 'open';
  return c.status || 'open';
}
const merging = (s, c) => ['open', 'waiting', 'stale'].includes(statusOf(s, c));
// a check is one claim about a target and, when it proposes one, one proposed value: an ask proposing another value (or none, where the
// open check proposes one) is a check of its own, so a merge never puts a value in front of the owner that the first asker did not propose
const keyOf = (target, claim, proposed) => `${target.kind === 'free' || target.kind === 'manuscript' ? `${target.item}|${fingerprint(clip(claim, 600).toLowerCase())}` : target.item}|${str(proposed?.value)}`;

const idOf = (key, at, by) => `ec-${fingerprint([key, at, by]).slice(-10)}`;
/** The id askCheck gives a new check asked at `at` by `by` (an app-made check answered in the change file that stores it). */
export function askedId({ claim, target, proposed = null, by = '' }, at) {
  const item = str(target?.item).trim() || 'free', kind = targetKindOf(item);
  const tgt = { kind, item, ...(kind === 'free' || kind === 'manuscript' ? { value: clip(target?.value, 600) } : {}) };
  const prop = proposed && str(proposed.value).trim() ? { value: clip(proposed.value, 600) } : null;
  return idOf(keyOf(tgt, clip(claim, 600), prop), at, by);
}

/**
 * Asks a check. A check for a target that has an open one (a free claim: the same claim) adds its evidence to that one instead.
 * Answers { id, merged, added }. `verified`: the pieces' found and fileHash were set by the caller's reading of the sources.
 */
export function askCheck(st, { claim, why = '', target, proposed = null, options = null, evidence = [], priority = 'normal', batch = '', by = '', verified = false }, { at = new Date().toISOString() } = {}) {
  const text = clip(claim, 600);
  if (!text) throw new Error('a check needs its claim');
  if (!target || typeof target !== 'object') throw new Error('a check needs its target ({ item: "value:<record>:<field>" | "ta:<record>" | "patient:<record>:<row>:<column>" | "free" … })');
  const item = str(target.item).trim() || 'free', kind = targetKindOf(item);
  if (!kind) throw new Error(`${item} is not a target (value:, ta:, ft:, study:, patient:, manuscript: or free)`);
  if (target.kind && target.kind !== kind) throw new Error(`target kind ${target.kind} does not match ${item}`);
  const rec = recordOfTarget({ item });
  if (rec && !(st.papers || []).some(p => p.id === rec)) throw new Error(`no record ${rec}`);
  if (kind === 'value' && !cellAt(st, item.slice(6))) throw new Error(`no value ${item.slice(6)}`);
  if (kind === 'patient' && !patientRow(st, patientItem(item)) && !proposalRow(st, patientItem(item))) throw new Error(`no patient row ${patientItem(item)?.row || item}`);
  if (!PRIORITIES.includes(priority)) throw new Error(`priority is ${PRIORITIES.join(' or ')}`);
  const pieces = (Array.isArray(evidence) ? evidence : []).map(p => normalizePiece(p, { verified }));
  const prop = proposed && typeof proposed === 'object' && str(proposed.value).trim() ? { value: clip(proposed.value, 600), ...(proposed.reason ? { reason: clip(proposed.reason, 600) } : {}) } : null;
  if (prop && kind === 'screening' && !['include', 'exclude', 'uncertain'].includes(prop.value)) throw new Error('a screening check proposes include, exclude or uncertain');
  if (prop && kind === 'screening' && prop.value === 'exclude' && !prop.reason) throw new Error('a proposed exclusion needs its reason');
  if (prop && (kind === 'study' || kind === 'free' || kind === 'manuscript')) throw new Error(`a ${kind} check proposes no value (write the claim)`);
  const tgt = { kind, item, ...(kind === 'free' || kind === 'manuscript' ? { value: clip(target.value, 600) } : {}), ...(rec && (kind === 'free' || kind === 'manuscript') ? { record: rec } : {}) };
  const ec = ensure(st), key = keyOf(tgt, text, prop);
  const open = Object.values(ec.items).find(c => keyOf(c.target, c.claim, c.proposed) === key && merging(st, c));
  if (open) {
    const c = ec.items[open.id] = { ...open, evidence: [...(open.evidence || [])] };   // lint-cells: not a value entry (an evidence check item)
    const added = addPieces(c, pieces);
    if (priority === 'high') c.priority = 'high';
    if (added && c.status === 'waiting') c.fresh = true;
    return { id: c.id, merged: true, added };
  }
  const id = idOf(key, at, by);
  const opts = Array.isArray(options) ? options.map(o => clip(o, 200)).filter(Boolean).slice(0, 20) : [];
  ec.items[id] = { id, at, by: clip(by, 120) || 'unknown', claim: text, ...(clip(why, 600) ? { why: clip(why, 600) } : {}), target: tgt, ...(prop ? { proposed: prop } : {}),
    ...(opts.length ? { options: opts } : {}), evidence: [], priority, ...(clip(batch, 120) ? { batch: clip(batch, 120) } : {}), status: 'open', answers: {} };
  const added = addPieces(ec.items[id], pieces);
  return { id, merged: false, added };
}
// adds the pieces a check does not hold yet (same hash and role); answers how many
function addPieces(c, pieces) {
  let n = 0;
  for (const p of pieces) if (!c.evidence.some(e => e.hash === p.hash && e.role === p.role)) { c.evidence.push(p); n++; }
  return n;
}
/** Adds evidence to a check; a waiting check is back in the queue, marked new evidence. Answers how many pieces were new. */
export function addEvidence(st, { id, evidence = [], verified = false }) {
  const ec = ensure(st), was = ec.items[str(id)];
  if (!was) throw new Error(`no check ${str(id)}`);
  if (was.status === 'withdrawn') throw new Error(`${id} was withdrawn`);
  const c = ec.items[was.id] = { ...was, evidence: [...(was.evidence || [])] };
  const n = addPieces(c, (Array.isArray(evidence) ? evidence : []).map(p => normalizePiece(p, { verified })));
  if (n && (c.status === 'waiting' || c.status === 'answered')) c.fresh = true;
  return n;
}
/** Takes an unanswered check off the queue. */
export function withdrawCheck(st, { id, by = '', why = '' }, { at = new Date().toISOString() } = {}) {
  const ec = ensure(st), was = ec.items[str(id)];
  if (!was) throw new Error(`no check ${str(id)}`);
  // an answered check stays: withdrawing it would take a stale answer off the owner's queue (an agent may withdraw only an unanswered ask)
  if (Object.keys(was.answers || {}).length) throw new Error(`${was.id} has an answer; it is not withdrawn (answer it again instead)`);
  ec.items[was.id] = { ...was, status: 'withdrawn', withdrawn: { at, by: clip(by, 120), ...(clip(why, 600) ? { why: clip(why, 600) } : {}) } };
  return ec.items[was.id];
}

/**
 * The change-file ops an answer writes before it is recorded, in order: the value it settles on first, then the value decision and the
 * person's check of it, so neither is stale the moment it is written. `internal` ops (decline_proposal, set_patient_cell, add_check_task)
 * are this module's own (applyInternal); the rest are lib/change-file.mjs ops.
 *
 * Value: true → the proposed value (set_value, its proposal taken), settle_value confirmed, person_check agree. false → the proposal
 * declined into state.rejections; a corrected value written, settled and checked agree with "Corrected from …" (a disagree entry would be
 * stale the moment the correction is written); with neither, person_check disagree with the note. more → person_check unsure and a task.
 * Screening: person_check with the claimed decision (true), the opposite with the reason (false), uncertain (more). Study: agree,
 * disagree, unsure. Patient, as a value: the proposed or corrected cell written first, then the person's check of the cell (agree,
 * disagree with the note, unsure and a task); a cell of a proposed row not yet in the table keeps the answer on the check alone.
 * Manuscript and free: the answer is kept on the check.
 */
export function answerOps(s, c, { person, verdict, value = '', note = '', missing = '', at = new Date().toISOString() }) {
  const who = str(person).trim();
  if (!who) throw new Error('an answer needs the name of the person who gave it');
  if (!VERDICTS.includes(str(verdict))) throw new Error(`verdict is ${VERDICTS.join(', ')}`);
  if (c.status === 'withdrawn') throw new Error(`${c.id} was withdrawn`);
  const kind = c.target.kind, item = c.target.item, why = `Evidence check ${c.id}: ${c.claim}`.slice(0, 600);
  const val = str(value).trim(), nt = str(note).trim(), now = targetValue(s, c.target);
  if (verdict === 'more' && !str(missing).trim() && !nt) throw new Error('needs more evidence: say what is missing');
  if (verdict === 'false' && !val && !nt && !c.proposed) throw new Error('false: give the correct value or a note saying why');
  const ops = [];
  const task = () => ops.push({ op: 'add_check_task', internal: true, check: c.id, text: `Find evidence: ${c.claim}`.slice(0, 200), notes: [missingName(missing), nt].filter(Boolean).join('. '), by: who, at });
  if (kind === 'value') {
    const key = item.slice(6), paper = (cellAt(s, key) || cellAt(s, key, { create: true })).study;
    const settle = (v, extra = '') => ops.push({ op: 'settle_value', paper, key, decision: 'confirmed', why: `${why}${extra}`.slice(0, 600), value: v, by: who, at });
    const check = (verdict2, v = '', n = nt) => ops.push({ op: 'person_check', item, person: who, verdict: verdict2, ...(v ? { value: v } : {}), ...(n ? { note: n } : {}), at });
    if (verdict === 'true') {
      const v = c.proposed ? c.proposed.value : now;
      if (c.proposed && v !== now) { ops.push({ op: 'set_value', key, value: v }); ops.push({ op: 'take_proposal', internal: true, key }); }
      settle(v); check('agree');
    } else if (verdict === 'false') {
      if (c.proposed) ops.push({ op: 'decline_proposal', internal: true, key, value: c.proposed.value, reason: nt || `Evidence check ${c.id}: false`, at });
      if (val && val !== now) { ops.push({ op: 'set_value', key, value: val }); settle(val, ` (corrected from ${JSON.stringify(now)})`); check('agree', '', [`Corrected from ${JSON.stringify(now)}`, nt].filter(Boolean).join('. ')); }
      else if (!c.proposed) check('disagree', val, nt);
    } else { check('unsure', '', [missingName(missing), nt].filter(Boolean).join('. ')); task(); }
  } else if (kind === 'screening') {
    const claimed = c.proposed?.value || '', reason = c.proposed?.reason || '';
    const pc = (decision, r = '') => ops.push({ op: 'person_check', item, person: who, decision, ...(r ? { reason: r } : {}), ...(nt ? { note: nt } : {}), at });
    if (verdict === 'true') { if (!claimed) throw new Error('this screening check claims no decision; answer false or needs more evidence'); pc(claimed, reason); }
    else if (verdict === 'false') {
      const opposite = val || (claimed === 'include' ? 'exclude' : claimed === 'exclude' ? 'include' : '');
      if (!['include', 'exclude', 'uncertain'].includes(opposite)) throw new Error('false: give the decision (include, exclude or uncertain)');
      if (opposite === 'exclude' && !nt) throw new Error('an exclusion needs its reason (the note)');
      pc(opposite, opposite === 'exclude' ? nt : '');
    } else { pc('uncertain'); task(); }
  } else if (kind === 'study') {
    const pc = v => ops.push({ op: 'person_check', item, person: who, verdict: v, ...(nt || missing ? { note: [missingName(missing), nt].filter(Boolean).join('. ') } : {}), at });
    if (verdict === 'true') pc('agree'); else if (verdict === 'false') { if (!nt) throw new Error('false: a note saying why'); pc('disagree'); } else { pc('unsure'); task(); }
  } else if (kind === 'patient') {
    const inTable = !!checkRecord(s, item);
    const check = (verdict2, v = '', n = nt) => { if (inTable) ops.push({ op: 'person_check', item, person: who, verdict: verdict2, ...(v ? { value: v } : {}), ...(n ? { note: n } : {}), at }); };
    if (verdict === 'true') { if (c.proposed && c.proposed.value !== now) ops.push({ op: 'set_patient_cell', internal: true, item, value: c.proposed.value, at }); check('agree'); }
    else if (verdict === 'false') {
      if (val && val !== now) { ops.push({ op: 'set_patient_cell', internal: true, item, value: val, at }); check('agree', '', [`Corrected from ${JSON.stringify(now)}`, nt].filter(Boolean).join('. ')); }
      else if (!c.proposed) check('disagree', val, nt);   // a claim that proposed a value is about the proposal, not the cell (as a value's)
    } else { check('unsure', '', [missingName(missing), nt].filter(Boolean).join('. ')); task(); }
  } else if (verdict === 'more') task();
  return ops;
}
const missingName = m => (MISSING.find(([k]) => k === m)?.[1] || str(m).trim());

/** Applies one of this module's own follow-on ops to the state. Answers a line. */
export function applyInternal(st, o) {
  if (o.op === 'decline_proposal') {
    const p = st.proposals?.[o.key];
    st.rejections = [...rejectionList(st), { key: o.key, proposal: p || { value: o.value, from: 'evidence-check' }, reason: str(o.reason).slice(0, 300), at: o.at }].slice(-500);
    if (p) { st.proposals = { ...st.proposals }; delete st.proposals[o.key]; }
    return `${o.key}: proposal declined`;
  }
  if (o.op === 'take_proposal') {
    if (st.proposals?.[o.key]) { st.proposals = { ...st.proposals }; delete st.proposals[o.key]; }
    return `${o.key}: proposal taken`;
  }
  if (o.op === 'set_patient_cell') {
    const p = patientItem(o.item);
    if (patientRow(st, p)) updatePatients(st, x => ofItem(p)(x) ? { ...x, [p.column]: o.value, updatedAt: o.at } : x);
    else {
      const j = (st.ipdProposals || []).findIndex(x => x?.id === p.row);
      if (j < 0) throw new Error(`no patient row ${p.row}`);
      st.ipdProposals = [...st.ipdProposals]; st.ipdProposals[j] = { ...st.ipdProposals[j], cells: { ...(st.ipdProposals[j].cells || {}), [p.column]: o.value } };
    }
    return `${p.row} ${p.column}: ${o.value}`;
  }
  if (o.op === 'add_check_task') {
    const t = makeTask({ text: o.text, notes: o.notes, priority: 'high', by: o.by, link: { view: `evidence-checks:${o.check}`, label: 'Claims to check' } }, { at: o.at });
    st.todos = [...(st.todos || []), t];
    o.task = t.id;
    return `Task: ${o.text.slice(0, 60)}`;
  }
  throw new Error(`no internal op ${o.op}`);
}

/** Records the answer after its follow-on ops ran: its version is the check's version now. Answers the entry. */
export function recordAnswer(st, c0, { person, verdict, value = '', note = '', missing = '', at = new Date().toISOString(), task = '' }) {
  const ec = ensure(st), c = { ...ec.items[c0.id] };
  const a = { at, verdict, ...(str(value).trim() ? { value: clip(value, 600) } : {}), note: clip(note, 2000), ...(verdict === 'more' && missing ? { missing: clip(missing, 60) } : {}), ...(task ? { task } : {}) };
  c.answers = { ...(c.answers || {}), [str(person).trim()]: a };
  c.status = verdict === 'more' ? 'waiting' : 'answered';
  delete c.fresh;
  ec.items[c.id] = c;
  a.version = versionOf(st, c);
  return a;
}

/** The checks waiting for a person, in order: open and stale (and waiting ones with new evidence); high priority first, then by study. */
export function queueOf(s, { order = null } = {}) {
  const rank = order || new Map((s.papers || []).map((p, i) => [p.id, i]));
  const rows = [];
  for (const c of checksOf(s)) { const st = statusOf(s, c); if (st === 'open' || st === 'stale') rows.push({ c, st }); }
  return rows.sort((a, b) => (a.c.priority === 'high' ? 0 : 1) - (b.c.priority === 'high' ? 0 : 1)
    || (rank.get(recordOfTarget(a.c.target)) ?? 1e9) - (rank.get(recordOfTarget(b.c.target)) ?? 1e9) || str(a.c.at).localeCompare(str(b.c.at)) || a.c.id.localeCompare(b.c.id))
    .map(r => ({ ...r.c, state: r.st }));
}
/**
 * One notification for an agent's batch of asks (an ask with no batch is a batch of its own), counting the batch's checks while it is unread;
 * a batch whose notice was read is not announced again. Opens the queue (the shell's "evidence-checks").
 */
export function noteAsked(st, { id, batch = '', by = '' }) {
  const key = `evidence-checks-${str(batch) || str(id)}`;
  const n = batch ? checksOf(st).filter(c => c.batch === batch).length || 1 : 1;
  const title = `${n === 1 ? 'A claim' : `${n} claims`} to check${by && by !== 'unknown' ? ` from ${clip(by, 60)}` : ''}`;
  const had = (st.notifications || []).find(x => x.id === key);
  if (!had) return notify(st, { id: key, title, detail: n === 1 ? clip(checkById(st, id)?.claim, 200) : '', view: 'evidence-checks' });
  if (!had.read && had.title !== title) st.notifications = st.notifications.map(x => (x.id === key ? { ...x, title, detail: '' } : x));
}
/** The stored check a target item (or, with `prefix`, any item under it) is waiting on: open, stale or waiting; else null. */
export function checkFor(s, item, { prefix = false } = {}) {
  for (const c of checksOf(s)) {
    const it = str(c.target?.item);
    if ((prefix ? it.startsWith(item) : it === item) && ['open', 'stale', 'waiting'].includes(statusOf(s, c))) return c;
  }
  return null;
}
/**
 * The change file of one answer: what the window applies, and what the MCP or the command line would apply for the same answer. An app-made
 * check (lib/evidence-made.mjs, not stored) is asked in the same file first, under the id ask_check gives it.
 */
export function answerFile(c, { person, verdict, value = '', note = '', missing = '', at = new Date().toISOString() }) {
  const ask = c.made ? { op: 'ask_check', ...c.ask, by: c.by, at, quiet: true } : null;
  const id = ask ? askedId(ask, at) : c.id;
  return { kind: 'lykos-changes', v: 1, by: person, what: `Evidence check: ${VERDICT_NAME[verdict]}`,
    changes: [...(ask ? [ask] : []), { op: 'answer_check', id, person, verdict, ...(value ? { value } : {}), ...(note ? { note } : {}), ...(missing ? { missing } : {}), at }] };
}

/** Who asked, in words: the app's own asks are signed app:<part> ("app:proof" is the proof checker). */
export const askerName = by => (str(by) === 'app:proof' ? 'the proof checker' : /^app:/.test(str(by)) ? 'Lykos' : str(by));

/** { open, stale, waiting, answered, withdrawn } of the stored checks. */
export function countsOf(s) {
  const out = { open: 0, stale: 0, waiting: 0, answered: 0, withdrawn: 0 };
  for (const c of checksOf(s)) out[statusOf(s, c)]++;
  return out;
}
export const isScreeningItem = item => { const k = checkItem(item)?.kind; return Boolean(k) && isScreening(k); };
