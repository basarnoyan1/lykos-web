// Pooled-proportion inputs read from an evidence table's text (plan §I,
// pooled proportions amendment 2026-09-28).
//
// An outcome may take its events and denominators from a text column of an
// extraction table instead of from numeric extraction fields:
//
//   outcome.derived = {
//     kind: 'text-counts',
//     template: 't_…',             // the table
//     column: 't_….mechanical_failure_revision',
//     items: ['revision'],         // the item's accepted names in that text
//     unit: 'arm',                 // each study arm is a row of the analysis
//     nColumn: 't_….arm_n',        // optional: "Arm 1 (n=32)", the arm's size
//     fromPercent: false,          // a lone percentage becomes a count only when true
//     subgroup: { column: 't_….surgical_intent', levels: [['Non-fusion', 'Non-fusion'], …] },
//   }
//
// Nothing is copied: the counts are read from the cells every time, so the
// analysis follows the table, a changed cell makes a saved result stale, and
// every row names the cell it came from. The same cell always reads the
// same way (lib/count-text.mjs), so a re-run is deterministic.
import { lib_arms$armsOf as armsOf, lib_arms$cellKey as cellKey, lib_arms$armLabel as armLabel } from "../boot.mjs";
import { lib_cells$valueOf as valueOf, lib_cells$cellsOf as cellsOf } from "../boot.mjs";
import { countFor, armSize, eachArm } from './count-text.mjs';
import { lib_review_studies$isIncluded as isIncluded } from "../boot.mjs";
import { store$get as liveState, store$getVersion as getVersion, store$inUpdate as inUpdate } from "../boot.mjs";

const textOf = v => (v == null ? '' : String(v.reported ?? v.value ?? ''));
const read = (s, study, column, arm = null) => valueOf(s, { study, column, arm });
const tidy = t => String(t ?? '').replace(/\s+/g, ' ').trim();
/** The label of an arm without its size: "Arm 1 (n=32)" → "Arm 1". */
export const armName = (label, i) => armLabel(label, i).replace(/\s*\(n\s*=.*$/i, '').trim() || `Arm ${i + 1}`;

/** The subgroup an arm's text falls in: its mapped level, or null (not reported or not mapped). */
export function subgroupLevel(sub, raw) {
  const t = tidy(raw);
  if (!sub || !t || /^(nr|na|not reported)$/i.test(t)) return null;
  if (!Array.isArray(sub.levels) || !sub.levels.length) return t;   // no map: each text is its own level
  const hit = sub.levels.find(([from]) => tidy(from).toLowerCase() === t.toLowerCase());
  return hit ? String(hit[1]) : null;
}

// The live state's answers until its version changes, as results() does (an Overview paint asked up to six times). Never in a reducer;
// one version kept. Callers never change what they get.
let liveMemo = null;
const memoOf = s => {
  if (!s || s !== liveState() || inUpdate()) return null;
  const v = getVersion();
  if (liveMemo?.v !== v || liveMemo.s !== s) liveMemo = { v, s, papersOf: null, units: new WeakMap() };
  return liveMemo;
};
/** Which papers have a cell in each column: Map(column id -> Set of paper ids), one walk of the cell keys. */
function papersByColumn(s) {
  const out = new Map();
  for (const r of cellsOf(s)) {
    const col = r.outcome ? `${r.column}~${r.outcome}` : r.column;
    let set = out.get(col); if (!set) out.set(col, set = new Set());
    set.add(r.study);
  }
  return out;
}

/** The studies a derived outcome reads: those in scope (included, once screening has decisions) with a row in the table. */
export function studiesOf(s, template) {
  const papers = s.papers || [];
  const decided = papers.some(p => s.screening?.[p.id] || s.fulltext?.[p.id]);
  const memo = memoOf(s), byCol = memo ? (memo.papersOf ||= papersByColumn(s)) : papersByColumn(s);
  const has = new Set();
  for (const c of template?.columns || []) for (const id of byCol.get(c.id) || []) has.add(id);
  return papers.filter(p => has.has(p.id) && (!decided || isIncluded(s, p.id))).sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Every unit (arm, or study) of a derived outcome with its count or the
 * reason it has none. Each unit: `{ id, paperId, arm, label, key, text,
 * armN, subgroupRaw, subgroup, status, events, n, reason }`, status 'count',
 * 'missing' or 'unreadable'.
 */
export function derivedUnits(s, derived) {
  const memo = derived && typeof derived === 'object' ? memoOf(s) : null;
  if (!memo) return unitsOf(s, derived);
  // the rule's text too: a rule changed in place, outside an update, is read afresh
  const rule = JSON.stringify(derived), hit = memo.units.get(derived);
  if (hit?.rule === rule) return hit.out.slice();
  const out = unitsOf(s, derived);
  memo.units.set(derived, { rule, out });
  return out.slice();
}
function unitsOf(s, derived) {
  if (derived?.kind === 'composite') return compositeUnits(s, derived);
  const template = (s.templates || []).find(t => t.id === derived?.template);
  if (!template) return [];
  const out = [];
  for (const p of studiesOf(s, template)) {
    const arms = derived.unit === 'study' ? null : armsOf(template, p.id);
    (arms || [null]).forEach((a, i) => {
      const arm = a?.id || null;
      const own = arm ? read(s, p.id, derived.column, arm) : null;
      const plain = read(s, p.id, derived.column);
      const key = own ? cellKey(p.id, derived.column, arm) : cellKey(p.id, derived.column);
      const text = textOf(own || plain);
      const cell = col => textOf(read(s, p.id, col, arm) || read(s, p.id, col));
      const armN = derived.nColumn ? armSize(cell(derived.nColumn)) ?? armSize(a?.label) : armSize(a?.label);
      const subgroupRaw = derived.subgroup?.column ? tidy(cell(derived.subgroup.column)) : '';
      const c = countFor(text, derived.items || [], { n: derived.fromPercent ? armN : null });
      const unit = { id: arm ? `${p.id}@${arm}` : p.id, paperId: p.id, arm,
        label: arm ? `${p.label || p.id}, ${armName(a.label, i)}` : (p.label || p.id),
        key, text: tidy(text), armN, subgroupRaw, subgroup: subgroupLevel(derived.subgroup, subgroupRaw),
        status: c.status, events: c.events ?? null, n: c.n ?? null, reason: c.reason || '',
        ...(c.fromPercent ? { derivation: `${c.percent}% of n = ${c.n}` } : {}) };
      // A count stated once for a study with several arms describes the
      // whole cohort, not an arm; so does a denominator larger than the arm.
      // Neither is a count of this arm: no events or n are kept for it.
      // "(each arm)" says the shared cell's counts are each arm's (Gao 2024: "Screw loosening 0/25; … (each arm)", 25 patients an arm)
      if (unit.status === 'count' && arm && !own && !eachArm(text)) Object.assign(unit, { status: 'unreadable', reason: 'stated for the whole study, not per arm', events: null, n: null });
      else if (unit.status === 'count' && arm && armN != null && unit.n > armN) Object.assign(unit, { status: 'unreadable', reason: `denominator ${unit.n} exceeds the arm's n = ${armN}`, events: null, n: null });
      out.push(unit);
    });
  }
  // by label, as a reader looks for a study; the id settles equal labels
  return out.sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
}

/**
 * The units of a composite outcome (`derived = { kind: 'composite', rule, parts: [outcome id], partial? }`): each arm any part reports, its events by the
 * rule over the parts that have a count there. `max`: the larger (the overlap between the parts is not reported); `sum`: the sum, never above the arm's
 * patients; `reported`: the first part. A unit is `partial` when a part has no count for it (unless `partial: false`); with no part counted it is missing.
 * A part that is itself a composite is read the same way. Nothing is copied: the parts' cells are read each time.
 */
export function compositeUnits(s, derived, seen = new Set()) {
  const parts = (derived.parts || []).map(id => (s.outcomes || []).find(o => o.id === id)).filter(o => o?.derived && !seen.has(o.id));
  const by = new Map(), order = [];
  parts.forEach((o, pi) => {
    const units = o.derived.kind === 'composite' ? compositeUnits(s, o.derived, new Set([...seen, o.id])) : derivedUnits(s, o.derived);
    for (const u of units) { if (!by.has(u.id)) { by.set(u.id, { base: u, parts: Array(parts.length).fill(null) }); order.push(u.id); } by.get(u.id).parts[pi] = u; }
  });
  return order.map(id => {
    const { base, parts: got } = by.get(id), counted = got.filter(u => u?.status === 'count');
    const ns = counted.map(u => u.n), n = ns.length ? ns.sort((a, b) => ns.filter(x => x === b).length - ns.filter(x => x === a).length || b - a)[0] : base.armN ?? null;
    const unit = { id, paperId: base.paperId, arm: base.arm, label: base.label, key: counted[0]?.key || base.key, keys: counted.map(u => u.key), text: counted.map(u => u.text).join('; '),
      armN: base.armN, subgroupRaw: base.subgroupRaw, subgroup: base.subgroup, parts: got.map(u => (u?.status === 'count' ? u.events : null)) };
    if (!counted.length) return { ...unit, status: got.some(u => u?.status === 'unreadable') ? 'unreadable' : 'missing', events: null, n: null, reason: 'No part of the outcome is reported' };
    const ev = counted.map(u => u.events);
    const events = derived.rule === 'sum' ? Math.min(ev.reduce((a, b) => a + b, 0), n) : derived.rule === 'reported' ? ev[0] : Math.max(...ev);
    return { ...unit, status: 'count', events, n, reason: '', partial: derived.partial !== false && counted.length < got.length };
  });
}

/**
 * The inputs of a derived outcome, in the shape `pooledInputs` returns:
 * `ready` (units with a count), `incomplete` (missing), `invalid`
 * (unreadable) and a snapshot that changes whenever a count, a unit's
 * subgroup (when one is used) or the rule that reads them changes.
 */
export function derivedInputs(s, derived, moderator = '') {
  const units = derivedUnits(s, derived);
  const ready = units.filter(u => u.status === 'count');
  const incomplete = units.filter(u => u.status === 'missing');
  const invalid = units.filter(u => u.status === 'unreadable');
  const rows = ready.map(u => [u.id, u.label, u.events, u.n, u.key, moderator ? u.subgroup ?? '' : '']);
  const pending = [...incomplete, ...invalid].map(u => [u.id, u.status, u.reason]).sort((a, b) => a[0].localeCompare(b[0]));
  const rule = derived.kind === 'composite' ? { kind: 'composite', rule: derived.rule, parts: derived.parts, partial: derived.partial !== false, ...(moderator ? { subgroup: derived.subgroup || null } : {}) } : { kind: derived.kind, template: derived.template, column: derived.column, items: derived.items, unit: derived.unit || 'arm',
    nColumn: derived.nColumn || '', fromPercent: !!derived.fromPercent, ...(moderator ? { subgroup: derived.subgroup || null } : {}) };
  return { ready, incomplete, invalid, units, measure: 'PR', unit: derived.unit || 'arm',
    studies: new Set(ready.map(u => u.paperId)).size,
    snapshot: JSON.stringify({ family: 'proportion', derived: rule, moderator, rows, pending }) };
}
