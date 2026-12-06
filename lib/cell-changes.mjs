// Changes as cells (plan v1, screen "Changes"; the Changes page's Data section, views/data-changes.mjs). The project's data history is the
// folder's history (lib/vcs.mjs), which keeps the project's sections as `.lykos/project.json#<section>`. A change file is applied after a
// commit "Before: <what>", so one change is the step from a commit to the next one (or to the project as it is now): its sections are the
// ones the next commit changed, and its cells come from comparing the study values, the patient rows and the proof store on both sides.
// Undo is the history's own restore of the change's sections from the commit before it (lib/vcs.mjs restore: it commits the project
// first, writes through the project's writer and deletes nothing), offered only while no later step changed any of those sections.
import { lib_cells$flatOf as flatOf, lib_cells$isLevelled as isLevelled, lib_cells$addressParts as addressParts } from "../boot.mjs";
import { lib_patient_cases$flatPatientsOf as flatPatientsOf, lib_patient_cases$isBucketed as isBucketed } from "../boot.mjs";

export const PROJECT = '.lykos/project.json';
/** The sections whose cells this page compares: study values, patient rows and their proofs. */
export const CELL_SECTIONS = Object.freeze(['values', 'participants', 'cellProofs']);
/** The project sections a path of the history names ('.lykos/project.json#values' → 'values'), or null for a folder file. */
export const sectionOf = p => (typeof p === 'string' && p.startsWith(`${PROJECT}#`) ? p.slice(PROJECT.length + 1).split(/[.#/]/)[0] || null : null);
const STAMPS = new Set(['savedAt']);   // written on every save: not a change of data, never restored by an undo
const sectionsOf = files => [...new Set((files || []).map(sectionOf).filter(k => k && !STAMPS.has(k)))];
const BEFORE = /^Before: /;

/**
 * The steps of the project's data, newest first, from the history's log (newest first, every commit): { from, to, what, kind, at, sections }.
 * `from` is the commit the step starts at, `to` the next commit or 'working' (the project as it is now; its sections are not known from the
 * log, null). `kind` is 'change' (a change file: "Before: <what>") or 'edit' (anything else: work in the app, a folder commit).
 * Steps whose next commit changed no project section are left out.
 */
export function dataSteps(log) {
  const out = [];
  for (let i = 0; i < (log || []).length; i++) {
    const c = log[i], n = i > 0 ? log[i - 1] : null;
    const sections = n ? sectionsOf(n.files) : null;
    if (n && !sections.length) continue;
    const change = BEFORE.test(c.message || '');
    out.push({ from: c.id, to: n ? n.id : 'working', what: change ? String(c.message).replace(BEFORE, '').split('\n')[0] : '', kind: change ? 'change' : 'edit',
      at: change ? c.at : (n?.at || c.at), toAt: n?.at || null, by: (change ? c.by : n?.by) || '', sections });
  }
  return out;
}

/** How long after a change file is applied the next version may be and still hold its cells alone (an apply saves at once). */
export const APPLY_SETTLE_MS = 60_000;
/**
 * Whether a change file's step may also hold edits made in the app (the history cannot tell them apart from the change's own cells):
 * when its next version came later than APPLY_SETTLE_MS after the apply (`appliedAt`, the change record's time, else the step's own), or
 * it runs to the project as it is now. An 'edit' step is edits in the app throughout: false.
 */
export function mayHoldAppEdits(step, appliedAt) {
  if (step?.kind !== 'change') return false;
  if (step.to === 'working') return true;
  const from = Date.parse(appliedAt || step.at), to = Date.parse(step.toAt);
  return !Number.isFinite(from) || !Number.isFinite(to) || to - from > APPLY_SETTLE_MS;
}

/** Whether a step can be undone: no later step changed any of its sections (`steps` newest first; a step to 'working' is the newest). */
export function undoBlockers(steps, step) {
  const i = steps.indexOf(step), mine = new Set(step.sections || []);
  if (i < 0) return ['not in the list'];
  const later = steps.slice(0, i), hit = new Set();
  for (const s of later) for (const k of s.sections || []) if (mine.has(k)) hit.add(s.what || 'Edits in Lykos');
  return [...hit];
}

// ---- cells ---------------------------------------------------------------------------------------------------------------------------
const ROW_META = new Set(['id', 'study_id', 'src', 'updatedAt', 'evidence', 'extractor', 'run_id']);
const json = v => (v === undefined ? undefined : JSON.stringify(v));
const flatValues = v => (!v || typeof v !== 'object' ? {} : isLevelled(v) ? flatOf(v) : v);
const flatRows = p => (!p ? [] : isBucketed(p) ? flatPatientsOf(p) : Array.isArray(p) ? p : []);
const shown = v => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));
const valueText = r => (r && typeof r === 'object' ? shown(r.reported_value ?? r.normalized_value) : '');
const studyOfKey = (k, r) => r?.study_id || r?.paper_id || addressParts(k).study;
const fieldOfKey = (k, r) => r?.field_id || addressParts(k).cell;
function proofIndex(cp) {
  const values = new Map(), patients = new Map();
  for (const [study, b] of Object.entries(cp && typeof cp === 'object' ? cp : {})) {
    for (const [k, p] of Object.entries(b?.values || {})) values.set(k, p);
    for (const [row, cols] of Object.entries(b?.patients || {})) patients.set(row, { study, cols });
  }
  return { values, patients };
}
const kindOf = (a, b, valueMoved, proofMoved) => (a === undefined ? 'Added' : b === undefined ? 'Removed' : valueMoved && proofMoved ? 'Value and proof' : valueMoved ? 'Value' : 'Proof');

/**
 * The cells that differ between two sides ({ values, participants, cellProofs }, each as stored: levelled or flat values, bucketed or flat
 * patient rows; a section left out reads as the same on both sides when `same` lists it). Answers rows { kind: 'value' | 'patient', study,
 * row, field, before, after, change }, `change` Added, Removed, Value, Proof or Value and proof, in study order.
 */
export function cellDiff(a = {}, b = {}) {
  const out = [];
  const pa = proofIndex(a.cellProofs), pb = proofIndex(b.cellProofs);
  const va = flatValues(a.values), vb = flatValues(b.values);
  for (const k of new Set([...Object.keys(va), ...Object.keys(vb)])) {
    if (k.startsWith('$')) continue;
    const x = va[k], y = vb[k], vm = json(x) !== json(y), pm = json(pa.values.get(k)) !== json(pb.values.get(k));
    if (!vm && !pm) continue;
    const r = y || x;
    out.push({ kind: 'value', study: studyOfKey(k, r), row: '', key: k, field: fieldOfKey(k, r), before: x === undefined ? null : valueText(x), after: y === undefined ? null : valueText(y),
      change: kindOf(x, y, vm && valueText(x) !== valueText(y), pm || (vm && valueText(x) === valueText(y))) });
  }
  const ra = new Map(flatRows(a.participants).filter(r => r?.id != null).map(r => [String(r.id), r]));
  const rb = new Map(flatRows(b.participants).filter(r => r?.id != null).map(r => [String(r.id), r]));
  for (const id of new Set([...ra.keys(), ...rb.keys(), ...pa.patients.keys(), ...pb.patients.keys()])) {
    const x = ra.get(id), y = rb.get(id), r = y || x;
    const ea = { ...(x?.evidence || {}), ...(pa.patients.get(id)?.cols || {}) }, eb = { ...(y?.evidence || {}), ...(pb.patients.get(id)?.cols || {}) };
    const cols = new Set([...Object.keys(x || {}), ...Object.keys(y || {}), ...Object.keys(ea), ...Object.keys(eb)].filter(c => !ROW_META.has(c)));
    for (const c of cols) {
      const u = x?.[c], v = y?.[c], vm = json(u) !== json(v), pm = json(ea[c]) !== json(eb[c]);
      if (!vm && !pm) continue;
      const had = !!x && (c in x || c in ea), has = !!y && (c in y || c in eb);
      out.push({ kind: 'patient', study: r?.study_id || pb.patients.get(id)?.study || pa.patients.get(id)?.study || '', row: id, label: shown(r?.label), field: c,
        before: had ? shown(u) : null, after: has ? shown(v) : null, change: kindOf(had ? 1 : undefined, has ? 1 : undefined, vm, pm) });
    }
  }
  return out.sort((p, q) => (p.study < q.study ? -1 : p.study > q.study ? 1 : (p.label || '').localeCompare(q.label || '') || p.field.localeCompare(q.field)));
}

/** A side's cell sections from the history ({ read(ref, path) } of lib/vcs.mjs) at a commit, parsed; a section not kept reads as undefined. */
export async function sectionsAt(repo, ref, sections = CELL_SECTIONS) {
  const out = {};
  for (const k of sections) {
    const bytes = await repo.read(ref, `${PROJECT}#${k}`);
    if (bytes == null) continue;
    const text = typeof bytes === 'string' ? bytes : new TextDecoder().decode(bytes);
    out[k] = text ? JSON.parse(text) : undefined;
  }
  return out;
}
